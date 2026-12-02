use soroban_sdk::{Address, Env, Map, Vec};

use crate::core::dag;
use crate::core::impact;
use crate::core::propagation;
use crate::core::types::{Amendment, Node, NodeChange, NodeStatus, Project, ProjectVersion};
use crate::error::AdendaError;
use crate::events;
use crate::modules::vault_adapter;
use crate::storage::{amendment, node, project};

/// Reserved id for validating create-changes. No stored node can hold it,
/// so validation of a created node only verifies that each dependency exists.
const CREATE_SENTINEL: u64 = u64::MAX;

fn contains_u64(list: &Vec<u64>, value: u64) -> bool {
    for i in 0..list.len() {
        if list.get(i) == Some(value) {
            return true;
        }
    }
    false
}

/// Validates every change in a batch cumulatively against a working copy of
/// `nodes`, catching duplicate targets, payee mutations, past deadlines, and
/// mutual intra-batch cycles (e.g. `A -> B` and `B -> A` in the same amendment).
pub(crate) fn validate_changes(
    env: &Env,
    nodes: &Map<u64, Node>,
    changes: &Vec<NodeChange>,
) -> Result<(), AdendaError> {
    let mut working = nodes.clone();
    let mut seen_targets: Vec<u64> = Vec::new(env);
    let now = env.ledger().timestamp();

    for change in changes.iter() {
        match change.target {
            None => {
                if change.payee.is_none() {
                    return Err(AdendaError::InvalidChange);
                }
                match change.amount {
                    Some(a) if a > 0 => {}
                    _ => return Err(AdendaError::InvalidAmount),
                }
                match change.deadline {
                    None => return Err(AdendaError::InvalidChange),
                    Some(d) if d <= now => return Err(AdendaError::InvalidDeadline),
                    Some(_) => {}
                }
                if let Some(dependencies) = &change.dependencies {
                    dag::assert_valid_dependencies(env, &working, CREATE_SENTINEL, dependencies)?;
                }
            }
            Some(t) => {
                if contains_u64(&seen_targets, t) {
                    return Err(AdendaError::InvalidChange);
                }
                if change.payee.is_some() {
                    return Err(AdendaError::InvalidChange);
                }
                let mut stored = working.get(t).ok_or(AdendaError::NodeNotFound)?;
                if matches!(stored.status, NodeStatus::Released | NodeStatus::Cancelled) {
                    return Err(AdendaError::InvalidChange);
                }
                if change.amount.is_none()
                    && change.deadline.is_none()
                    && change.dependencies.is_none()
                {
                    return Err(AdendaError::InvalidChange);
                }
                if let Some(a) = change.amount {
                    if a <= 0 {
                        return Err(AdendaError::InvalidAmount);
                    }
                }
                if let Some(d) = change.deadline {
                    if d <= now {
                        return Err(AdendaError::InvalidDeadline);
                    }
                }
                if let Some(dependencies) = &change.dependencies {
                    dag::assert_valid_dependencies(env, &working, t, dependencies)?;
                    stored.dependencies = dependencies.clone();
                    working.set(t, stored);
                }
                seen_targets.push_back(t);
            }
        }
    }
    Ok(())
}

pub fn create_amendment(
    env: &Env,
    project_id: u64,
    changes: Vec<NodeChange>,
) -> Result<u64, AdendaError> {
    let mut proj = project::get(env, project_id)?;
    proj.admin.require_auth();
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    if changes.len() == 0 {
        return Err(AdendaError::InvalidChange);
    }
    let nodes = node::load_all(env, project_id, proj.node_count)?;
    validate_changes(env, &nodes, &changes)?;

    let report = impact::simulate(env, &nodes, &changes)?;
    let mut signers = propagation::required_signers(env, &proj.funder, &nodes, &report.affected)?;
    for change in changes.iter() {
        if change.target.is_none() {
            let payee = change.payee.clone().ok_or(AdendaError::InvalidChange)?;
            if !propagation::contains_address(&signers, &payee) {
                signers.push_back(payee);
            }
        }
    }

    proj.amendment_count += 1;
    let aid = proj.amendment_count;
    project::set(env, &proj);
    amendment::set(
        env,
        &Amendment {
            id: aid,
            project_id,
            changes,
            required_signers: signers.clone(),
            signatures: Vec::new(env),
            required_funding: report.required_funding,
            funded_so_far: 0,
            executed: false,
        },
    );
    events::amendment::created(env, project_id, aid, &signers, report.required_funding);
    Ok(aid)
}

pub fn sign_amendment(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
    signer: Address,
) -> Result<bool, AdendaError> {
    let mut proj = project::get(env, project_id)?;
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    let mut prop = amendment::get(env, project_id, amendment_id)?;
    if prop.executed {
        return Err(AdendaError::AlreadyExecuted);
    }
    signer.require_auth();
    if !propagation::contains_address(&prop.required_signers, &signer) {
        return Err(AdendaError::NotRequiredSigner);
    }
    if propagation::contains_address(&prop.signatures, &signer) {
        return Err(AdendaError::AlreadySigned);
    }
    prop.signatures.push_back(signer.clone());
    events::amendment::signed(env, project_id, amendment_id, &signer, prop.signatures.len());
    try_execute(env, &mut proj, &mut prop)?;
    amendment::set(env, &prop);
    Ok(prop.executed)
}

/// Claims unallocated SAC vault funds pushed into `C_adenda` toward an
/// amendment's required funding. Executes the amendment automatically if all
/// signatures and required funding are satisfied.
pub fn claim_push_deposit(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
    amount: i128,
) -> Result<bool, AdendaError> {
    let mut proj = project::get(env, project_id)?;
    project::get_platform_admin(env).require_auth();
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    if amount <= 0 {
        return Err(AdendaError::InvalidAmount);
    }
    let mut prop = amendment::get(env, project_id, amendment_id)?;
    if prop.executed {
        return Err(AdendaError::AlreadyExecuted);
    }
    let new_total = prop
        .funded_so_far
        .checked_add(amount)
        .ok_or(AdendaError::InvalidAmount)?;
    if new_total > prop.required_funding {
        return Err(AdendaError::Overfunding);
    }

    vault_adapter::claim_push(env, &proj.token, amount)?;

    prop.funded_so_far = new_total;
    amendment::set(env, &prop);
    events::settlement::funds_locked(
        env,
        project_id,
        amendment_id,
        &env.current_contract_address(),
        amount,
        new_total,
    );
    try_execute(env, &mut proj, &mut prop)?;
    amendment::set(env, &prop);
    Ok(prop.executed)
}

/// If all signatures are present and funding is complete, re-validates all
/// changes against current live state, applies every change, advances the
/// version, and refunds any downward-delta excess to the funder.
fn try_execute(env: &Env, proj: &mut Project, prop: &mut Amendment) -> Result<(), AdendaError> {
    if prop.executed {
        return Ok(());
    }
    if prop.signatures.len() != prop.required_signers.len() {
        return Ok(());
    }
    if prop.funded_so_far < prop.required_funding {
        return Ok(());
    }
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }

    let mut nodes = node::load_all(env, proj.id, proj.node_count)?;
    validate_changes(env, &nodes, &prop.changes)?;

    let (changed, total_refund) = apply(env, proj, &mut nodes, prop)?;
    for id in changed.iter() {
        let n = nodes.get(id).ok_or(AdendaError::NodeNotFound)?;
        node::set(env, proj.id, &n);
    }
    proj.version += 1;
    project::set(env, proj);
    let (budget, max_deadline) = totals(&nodes)?;
    project::save_version(
        env,
        proj.id,
        &ProjectVersion {
            version: proj.version,
            budget,
            max_deadline,
            ledger: env.ledger().sequence(),
        },
    );
    prop.executed = true;
    amendment::set(env, prop);

    if total_refund > 0 {
        vault_adapter::refund(env, &proj.token, &proj.funder, total_refund)?;
    }
    events::amendment::activated(env, proj.id, prop.id, proj.version, budget);
    Ok(())
}

fn totals(nodes: &Map<u64, Node>) -> Result<(i128, u64), AdendaError> {
    let mut budget: i128 = 0;
    let mut max_deadline: u64 = 0;
    for id in nodes.keys().iter() {
        if let Some(n) = nodes.get(id) {
            if matches!(n.status, NodeStatus::Cancelled) {
                continue;
            }
            budget = budget
                .checked_add(n.amount)
                .ok_or(AdendaError::InvalidAmount)?;
            if n.deadline > max_deadline {
                max_deadline = n.deadline;
            }
        }
    }
    Ok((budget, max_deadline))
}

/// Applies changes to the in-memory node map and returns `(changed_ids, total_refund)`.
/// Positive deltas are covered by the amendment funding, so funded amounts
/// increase here. Downward deltas where `funded_amount > new_amount` cap
/// `funded_amount` and accumulate the excess to refund to `proj.funder`.
/// A modified Approved node reverts to Funded/Draft and requires re-approval.
fn apply(
    env: &Env,
    proj: &mut Project,
    nodes: &mut Map<u64, Node>,
    prop: &Amendment,
) -> Result<(Vec<u64>, i128), AdendaError> {
    let mut changed: Vec<u64> = Vec::new(env);
    let mut total_refund: i128 = 0;
    for change in prop.changes.iter() {
        match change.target {
            None => {
                proj.node_count += 1;
                let id = proj.node_count;
                let amount = change.amount.ok_or(AdendaError::InvalidChange)?;
                nodes.set(
                    id,
                    Node {
                        id,
                        payee: change.payee.clone().ok_or(AdendaError::InvalidChange)?,
                        amount,
                        funded_amount: amount,
                        deadline: change.deadline.ok_or(AdendaError::InvalidChange)?,
                        dependencies: change.dependencies.clone().unwrap_or(Vec::new(env)),
                        tranches: Vec::new(env),
                        status: NodeStatus::Funded,
                        delivered_at: 0,
                    },
                );
                changed.push_back(id);
            }
            Some(t) => {
                let mut n = nodes.get(t).ok_or(AdendaError::NodeNotFound)?;
                if let Some(a) = change.amount {
                    if a > n.amount {
                        let delta = a
                            .checked_sub(n.amount)
                            .ok_or(AdendaError::InvalidAmount)?;
                        n.funded_amount = n
                            .funded_amount
                            .checked_add(delta)
                            .ok_or(AdendaError::InvalidAmount)?;
                    } else if n.funded_amount > a {
                        let excess = n
                            .funded_amount
                            .checked_sub(a)
                            .ok_or(AdendaError::InvalidAmount)?;
                        total_refund = total_refund
                            .checked_add(excess)
                            .ok_or(AdendaError::InvalidAmount)?;
                        n.funded_amount = a;
                    }
                    n.amount = a;
                }
                if let Some(d) = change.deadline {
                    n.deadline = d;
                }
                if let Some(dependencies) = change.dependencies.clone() {
                    n.dependencies = dependencies;
                }
                n.delivered_at = 0;
                n.status = if n.funded_amount >= n.amount {
                    NodeStatus::Funded
                } else {
                    NodeStatus::Draft
                };
                nodes.set(t, n);
                changed.push_back(t);
            }
        }
    }
    Ok((changed, total_refund))
}
