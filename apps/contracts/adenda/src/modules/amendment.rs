use soroban_sdk::{Address, Env, Map, Vec};

use crate::core::propagation;
use crate::core::dag;
use crate::core::impact;
use crate::core::types::{Amendment, Node, NodeChange, NodeStatus, Project, ProjectVersion};
use crate::error::AdendaError;
use crate::events;
use crate::modules::vault_adapter;
use crate::storage::{amendment, node, project};

/// Reserved id for validating create-changes. No stored node can hold it,
/// so validation of a created node only verifies that each dependency exists.
const CREATE_SENTINEL: u64 = u64::MAX;

pub(crate) fn validate_change(
    env: &Env,
    nodes: &Map<u64, Node>,
    change: &NodeChange,
) -> Result<(), AdendaError> {
    match change.target {
        None => {
            if change.payee.is_none() {
                return Err(AdendaError::InvalidChange);
            }
            match change.amount {
                Some(a) if a > 0 => {}
                _ => return Err(AdendaError::InvalidAmount),
            }
            if change.deadline.is_none() {
                return Err(AdendaError::InvalidChange);
            }
            if let Some(dependencies) = &change.dependencies {
                dag::assert_valid_dependencies(env, nodes, CREATE_SENTINEL, dependencies)?;
            }
            Ok(())
        }
        Some(t) => {
            let stored = nodes.get(t).ok_or(AdendaError::NodeNotFound)?;
            if matches!(stored.status, NodeStatus::Released | NodeStatus::Cancelled) {
                return Err(AdendaError::InvalidChange);
            }
            if change.amount.is_none() && change.deadline.is_none() && change.dependencies.is_none()
            {
                return Err(AdendaError::InvalidChange);
            }
            if let Some(a) = change.amount {
                if a <= 0 {
                    return Err(AdendaError::InvalidAmount);
                }
            }
            if let Some(dependencies) = &change.dependencies {
                dag::assert_valid_dependencies(env, nodes, t, dependencies)?;
            }
            Ok(())
        }
    }
}

pub fn create_amendment(
    env: &Env,
    project_id: u64,
    changes: Vec<NodeChange>,
) -> Result<u64, AdendaError> {
    let mut proj = project::get(env, project_id)?;
    proj.admin.require_auth();
    if changes.len() == 0 {
        return Err(AdendaError::InvalidChange);
    }
    let nodes = node::load_all(env, project_id, proj.node_count)?;
    for change in changes.iter() {
        validate_change(env, &nodes, &change)?;
    }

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
    try_execute(env, project_id, &mut prop)?;
    amendment::set(env, &prop);
    Ok(prop.executed)
}

/// Records a deposit as internal accounting. Transfers no tokens until the
/// vault is defined.
pub fn fund_amendment(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
    from: Address,
    amount: i128,
) -> Result<bool, AdendaError> {
    let proj: Project = project::get(env, project_id)?;
    from.require_auth();
    if from != proj.funder {
        return Err(AdendaError::Unauthorized);
    }
    if amount <= 0 {
        return Err(AdendaError::InvalidAmount);
    }
    let mut prop = amendment::get(env, project_id, amendment_id)?;
    if prop.executed {
        return Err(AdendaError::AlreadyExecuted);
    }
    vault_adapter::record_accounting_deposit(&mut prop, amount)?;
    events::settlement::funds_locked(env, project_id, amendment_id, &from, amount, prop.funded_so_far);
    try_execute(env, project_id, &mut prop)?;
    amendment::set(env, &prop);
    Ok(prop.executed)
}

/// If all signatures are present and funding is complete, applies every
/// change and advances the version. Otherwise performs no state change,
/// preserving atomicity. Mutates `prop` in place; callers persist it, so this
/// function performs no storage write itself.
fn try_execute(env: &Env, project_id: u64, prop: &mut Amendment) -> Result<(), AdendaError> {
    if prop.executed {
        return Ok(());
    }
    if prop.signatures.len() != prop.required_signers.len() {
        return Ok(());
    }
    if prop.funded_so_far < prop.required_funding {
        return Ok(());
    }
    let mut proj = project::get(env, project_id)?;
    let mut nodes = node::load_all(env, project_id, proj.node_count)?;
    let changed = apply(env, &mut proj, &mut nodes, prop)?;
    for id in changed.iter() {
        let n = nodes.get(id).ok_or(AdendaError::NodeNotFound)?;
        node::set(env, project_id, &n);
    }
    proj.version += 1;
    project::set(env, &proj);
    let (budget, max_deadline) = totals(&nodes);
    project::save_version(
        env,
        project_id,
        &ProjectVersion {
            version: proj.version,
            budget,
            max_deadline,
            ledger: env.ledger().sequence(),
        },
    );
    prop.executed = true;
    events::amendment::activated(env, project_id, prop.id, proj.version, budget);
    Ok(())
}

fn totals(nodes: &Map<u64, Node>) -> (i128, u64) {
    let mut budget: i128 = 0;
    let mut max_deadline: u64 = 0;
    for id in nodes.keys().iter() {
        if let Some(n) = nodes.get(id) {
            budget += n.amount;
            if n.deadline > max_deadline {
                max_deadline = n.deadline;
            }
        }
    }
    (budget, max_deadline)
}

/// Applies changes to the in-memory node map and returns the changed ids.
/// Positive deltas are covered by the amendment funding, so funded amounts
/// increase here. A modified Approved node reverts to Funded/Draft and
/// requires re-approval.
fn apply(
    env: &Env,
    proj: &mut Project,
    nodes: &mut Map<u64, Node>,
    prop: &Amendment,
) -> Result<Vec<u64>, AdendaError> {
    let mut changed: Vec<u64> = Vec::new(env);
    for change in prop.changes.iter() {
        match change.target {
            None => {
                proj.node_count += 1;
                let id = proj.node_count;
                let amount = change.amount.clone().ok_or(AdendaError::InvalidChange)?;
                nodes.set(
                    id,
                    Node {
                        id,
                        payee: change.payee.clone().ok_or(AdendaError::InvalidChange)?,
                        amount,
                        funded_amount: amount,
                        deadline: change.deadline.clone().ok_or(AdendaError::InvalidChange)?,
                        dependencies: change.dependencies.clone().unwrap_or(Vec::new(env)),
                        tranches: Vec::new(env),
                        status: NodeStatus::Funded,
                    },
                );
                changed.push_back(id);
            }
            Some(t) => {
                let mut n = nodes.get(t).ok_or(AdendaError::NodeNotFound)?;
                if let Some(a) = change.amount {
                    if a > n.amount {
                        n.funded_amount += a - n.amount;
                    }
                    n.amount = a;
                }
                if let Some(d) = change.deadline {
                    n.deadline = d;
                }
                if let Some(dependencies) = change.dependencies.clone() {
                    n.dependencies = dependencies;
                }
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
    Ok(changed)
}
