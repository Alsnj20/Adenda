use soroban_sdk::{Env, Map, Vec};

use crate::core::propagation;
use crate::core::types::{Amendment, Node, NodeStatus, Project, ProjectVersion};
use crate::core::utils::contains_u64;
use crate::error::AdendaError;
use crate::events;
use crate::modules::amendment_validate::validate_changes;
use crate::modules::vault_adapter;
use crate::storage::{node, project};

pub(crate) fn try_execute(
    env: &Env,
    proj: &mut Project,
    prop: &mut Amendment,
) -> Result<(), AdendaError> {
    if prop.executed
        || prop.signatures.len() != prop.required_signers.len()
        || prop.funded_so_far < prop.required_funding
    {
        return Ok(());
    }
    if proj.cancelled || prop.base_version != proj.version {
        return Err(AdendaError::InvalidChange);
    }

    let mut nodes = node::load_all(env, proj.id, proj.node_count)?;
    validate_changes(env, &nodes, &prop.changes, &proj.arbiter)?;

    let (changed, direct_targets, total_refund) = apply(env, proj, &mut nodes, prop)?;
    for id in changed.iter() {
        let n = nodes.get(id).ok_or(AdendaError::NodeNotFound)?;
        node::set(env, proj.id, &n);
    }
    let affected = propagation::collect_affected(env, &nodes, &direct_targets);
    for id in affected.iter() {
        if contains_u64(&changed, id) {
            continue;
        }
        let mut d = nodes.get(id).ok_or(AdendaError::NodeNotFound)?;
        if matches!(
            d.status,
            NodeStatus::Approved | NodeStatus::Delivered | NodeStatus::Disputed
        ) {
            d.status = if d.funded_amount >= d.amount {
                NodeStatus::Funded
            } else {
                NodeStatus::Draft
            };
            d.delivered_at = 0;
            d.evidence_hash = None;
            nodes.set(id, d.clone());
            node::set(env, proj.id, &d);
        }
    }
    proj.version += 1;
    proj.pending_amendment_id = None;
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

    if total_refund > 0 {
        vault_adapter::refund(env, proj.id, &proj.token, &proj.funder, total_refund)?;
        events::amendment::excess_refunded(env, proj.id, prop.id, &proj.funder, total_refund);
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

fn apply(
    env: &Env,
    proj: &mut Project,
    nodes: &mut Map<u64, Node>,
    prop: &Amendment,
) -> Result<(Vec<u64>, Vec<u64>, i128), AdendaError> {
    let mut direct_targets: Vec<u64> = Vec::new(env);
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
                        status: NodeStatus::Funded,
                        delivered_at: 0,
                        meta_hash: change.meta_hash.clone(),
                        evidence_hash: None,
                    },
                );
                changed.push_back(id);
            }
            Some(t) => {
                let mut n = nodes.get(t).ok_or(AdendaError::NodeNotFound)?;
                if let Some(a) = change.amount {
                    if a > n.amount {
                        let delta = a.checked_sub(n.amount).ok_or(AdendaError::InvalidAmount)?;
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
                if let Some(meta_hash) = change.meta_hash.clone() {
                    n.meta_hash = Some(meta_hash);
                }
                n.delivered_at = 0;
                n.evidence_hash = None;
                n.status = if n.funded_amount >= n.amount {
                    NodeStatus::Funded
                } else {
                    NodeStatus::Draft
                };
                nodes.set(t, n);
                changed.push_back(t);
                direct_targets.push_back(t);
            }
        }
    }
    Ok((changed, direct_targets, total_refund))
}
