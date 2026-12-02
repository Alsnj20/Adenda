//! Settlement with real SAC token transfers through `vault_adapter`.

use soroban_sdk::{Env, Vec};

use crate::core::types::{Node, NodeStatus};
use crate::error::AdendaError;
use crate::events;
use crate::modules::vault_adapter;
use crate::storage::{node, project};

fn contains_u64(list: &Vec<u64>, value: u64) -> bool {
    for i in 0..list.len() {
        if list.get(i) == Some(value) {
            return true;
        }
    }
    false
}

pub fn release_batch(
    env: &Env,
    project_id: u64,
    node_ids: Vec<u64>,
) -> Result<(), AdendaError> {
    let proj = project::get(env, project_id)?;
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }

    // Validate all node_ids first (reject duplicates, unapproved, or underfunded).
    let mut seen: Vec<u64> = Vec::new(env);
    let mut targets: Vec<Node> = Vec::new(env);
    for id in node_ids.iter() {
        if contains_u64(&seen, id) {
            return Err(AdendaError::InvalidChange);
        }
        let n = node::get(env, project_id, id)?;
        if !matches!(n.status, NodeStatus::Approved) || n.funded_amount < n.amount {
            return Err(AdendaError::NotApprovable);
        }
        seen.push_back(id);
        targets.push_back(n);
    }

    // Persist state transitions BEFORE external token transfers.
    for mut n in targets.iter() {
        n.status = NodeStatus::Released;
        node::set(env, project_id, &n);
        vault_adapter::pay(env, &proj.token, &n.payee, n.amount)?;
    }

    events::settlement::batch_released(env, project_id, node_ids.len());
    Ok(())
}

/// Cancels a project: marks it cancelled, pays out Approved nodes, cancels
/// Draft/Funded/Delivered/Disputed nodes, and issues a single refund of
/// unexecuted funded amounts back to `proj.funder`.
///
/// Requires either the project's neutral `arbiter` (`by_arbiter == true`) or
/// 2-of-2 authorization from both `proj.admin` and `proj.funder` (`by_arbiter == false`).
pub fn cancel_project(
    env: &Env,
    project_id: u64,
    by_arbiter: bool,
) -> Result<i128, AdendaError> {
    let mut proj = project::get(env, project_id)?;
    if by_arbiter {
        match &proj.arbiter {
            Some(arb) => arb.require_auth(),
            None => return Err(AdendaError::Unauthorized),
        }
    } else {
        proj.admin.require_auth();
        proj.funder.require_auth();
    }
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    proj.cancelled = true;
    project::set(env, &proj);

    let mut refundable: i128 = 0;
    for id in 1..=proj.node_count {
        let mut n = node::get(env, project_id, id)?;
        match n.status {
            NodeStatus::Released | NodeStatus::Cancelled => {}
            NodeStatus::Approved if n.funded_amount >= n.amount => {
                n.status = NodeStatus::Released;
                node::set(env, project_id, &n);
                vault_adapter::pay(env, &proj.token, &n.payee, n.amount)?;
            }
            _ => {
                refundable = refundable
                    .checked_add(n.funded_amount)
                    .ok_or(AdendaError::InvalidAmount)?;
                n.funded_amount = 0;
                n.delivered_at = 0;
                n.status = NodeStatus::Cancelled;
                node::set(env, project_id, &n);
            }
        }
    }

    if refundable > 0 {
        vault_adapter::refund(env, &proj.token, &proj.funder, refundable)?;
    }
    events::settlement::project_cancelled(env, project_id, refundable);
    Ok(refundable)
}
