//! Settlement without value transfer. Updates node statuses and computes
//! the refundable remainder.

use soroban_sdk::{Env, Vec};

use crate::core::types::NodeStatus;
use crate::error::AdendaError;
use crate::events;
use crate::storage::{node, project};

pub fn release_batch(
    env: &Env,
    project_id: u64,
    node_ids: Vec<u64>,
) -> Result<(), AdendaError> {
    let proj = project::get(env, project_id)?;
    proj.admin.require_auth();
    for id in node_ids.iter() {
        let mut n = node::get(env, project_id, id)?;
        if !matches!(n.status, NodeStatus::Approved) || n.funded_amount < n.amount {
            return Err(AdendaError::NotApprovable);
        }
        n.status = NodeStatus::Released;
        node::set(env, project_id, &n);
    }
    events::settlement::batch_released(env, project_id, node_ids.len());
    Ok(())
}

/// Transitions Approved nodes to Released, cancels all other pending nodes,
/// and returns the funded amount that was never executed, for return to the
/// funder. Performs no transfers.
pub fn cancel_project(env: &Env, project_id: u64) -> Result<i128, AdendaError> {
    let proj = project::get(env, project_id)?;
    proj.admin.require_auth();
    let mut refundable: i128 = 0;
    for id in 1..=proj.node_count {
        let mut n = node::get(env, project_id, id)?;
        match n.status {
            NodeStatus::Released => {}
            NodeStatus::Approved => {
                n.status = NodeStatus::Released;
                node::set(env, project_id, &n);
            }
            _ => {
                refundable += n.funded_amount;
                n.status = NodeStatus::Cancelled;
                node::set(env, project_id, &n);
            }
        }
    }
    events::settlement::project_cancelled(env, project_id, refundable);
    Ok(refundable)
}
