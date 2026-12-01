use soroban_sdk::{Env, Map, Vec};

use crate::core::propagation;
use crate::core::types::{AmendmentImpact, Node, NodeChange, NodeStatus};
use crate::error::AdendaError;

/// Simulates budget and deadlines as if the changes were applied, without
/// writing state. Requires validated input: all targets must exist.
pub fn simulate(
    env: &Env,
    nodes: &Map<u64, Node>,
    changes: &Vec<NodeChange>,
) -> Result<AmendmentImpact, AdendaError> {
    let mut budget_before: i128 = 0;
    let mut max_before: u64 = 0;
    for id in nodes.keys().iter() {
        if let Some(n) = nodes.get(id) {
            if matches!(n.status, NodeStatus::Cancelled) {
                continue;
            }
            budget_before = budget_before
                .checked_add(n.amount)
                .ok_or(AdendaError::InvalidAmount)?;
            if n.deadline > max_before {
                max_before = n.deadline;
            }
        }
    }

    let mut budget_after = budget_before;
    let mut required_funding: i128 = 0;
    let mut seeds: Vec<u64> = Vec::new(env);

    for change in changes.iter() {
        match change.target {
            None => {
                let amount = change.amount.ok_or(AdendaError::InvalidChange)?;
                budget_after = budget_after
                    .checked_add(amount)
                    .ok_or(AdendaError::InvalidAmount)?;
                required_funding = required_funding
                    .checked_add(amount)
                    .ok_or(AdendaError::InvalidAmount)?;
            }
            Some(t) => {
                let node = nodes.get(t).ok_or(AdendaError::NodeNotFound)?;
                seeds.push_back(t);
                if let Some(a) = change.amount {
                    let diff = a
                        .checked_sub(node.amount)
                        .ok_or(AdendaError::InvalidAmount)?;
                    budget_after = budget_after
                        .checked_add(diff)
                        .ok_or(AdendaError::InvalidAmount)?;
                    if diff > 0 {
                        required_funding = required_funding
                            .checked_add(diff)
                            .ok_or(AdendaError::InvalidAmount)?;
                    }
                }
            }
        }
    }

    // Compute the resulting latest deadline: apply date overrides to stored
    // active nodes first, then include created nodes.
    let mut max_after: u64 = 0;
    for id in nodes.keys().iter() {
        if let Some(n) = nodes.get(id) {
            if matches!(n.status, NodeStatus::Cancelled) {
                continue;
            }
            let mut d = n.deadline;
            for change in changes.iter() {
                if change.target == Some(id) {
                    if let Some(nd) = change.deadline {
                        d = nd;
                    }
                }
            }
            if d > max_after {
                max_after = d;
            }
        }
    }
    for change in changes.iter() {
        if change.target.is_none() {
            if let Some(d) = change.deadline {
                if d > max_after {
                    max_after = d;
                }
            }
        }
    }

    let delta = budget_after
        .checked_sub(budget_before)
        .ok_or(AdendaError::InvalidAmount)?;
    let affected = propagation::collect_affected(env, nodes, &seeds);
    Ok(AmendmentImpact {
        budget_before,
        budget_after,
        delta,
        max_deadline_before: max_before,
        max_deadline_after: max_after,
        required_funding,
        affected,
    })
}
