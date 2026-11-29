use soroban_sdk::{Env, Map, Vec};

use crate::core::propagation;
use crate::core::types::{AmendmentImpact, Node, NodeChange};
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
            budget_before += n.amount;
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
                let amount = change.amount.clone().ok_or(AdendaError::InvalidChange)?;
                budget_after += amount;
                required_funding += amount;
            }
            Some(t) => {
                let node = nodes.get(t).ok_or(AdendaError::NodeNotFound)?;
                seeds.push_back(t);
                if let Some(a) = change.amount {
                    budget_after += a - node.amount;
                    if a > node.amount {
                        required_funding += a - node.amount;
                    }
                }
            }
        }
    }

    // Compute the resulting latest deadline: apply date overrides to stored
    // nodes first, then include created nodes.
    let mut max_after: u64 = 0;
    for id in nodes.keys().iter() {
        if let Some(n) = nodes.get(id) {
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

    let affected = propagation::collect_affected(env, nodes, &seeds);
    Ok(AmendmentImpact {
        budget_before,
        budget_after,
        delta: budget_after - budget_before,
        max_deadline_before: max_before,
        max_deadline_after: max_after,
        required_funding,
        affected,
    })
}
