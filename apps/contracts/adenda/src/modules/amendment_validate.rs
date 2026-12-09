use soroban_sdk::{Address, Env, Map, Vec};

use crate::core::dag;
use crate::core::types::{Node, NodeChange, NodeStatus};
use crate::core::utils::contains_u64;
use crate::error::AdendaError;

pub(crate) fn validate_changes(
    env: &Env,
    nodes: &Map<u64, Node>,
    changes: &Vec<NodeChange>,
    arbiter: &Option<Address>,
) -> Result<(), AdendaError> {
    let mut working = nodes.clone();
    let mut seen_targets: Vec<u64> = Vec::new(env);
    let now = env.ledger().timestamp();
    let mut next_id: u64 = 0;
    for id in nodes.keys().iter() {
        if id > next_id {
            next_id = id;
        }
    }

    for change in changes.iter() {
        match change.target {
            None => {
                let payee = change.payee.clone().ok_or(AdendaError::InvalidChange)?;
                if arbiter.as_ref() == Some(&payee) {
                    return Err(AdendaError::InvalidChange);
                }
                let amount = match change.amount {
                    Some(a) if a > 0 => a,
                    _ => return Err(AdendaError::InvalidAmount),
                };
                let deadline = match change.deadline {
                    None => return Err(AdendaError::InvalidChange),
                    Some(d) if d <= now => return Err(AdendaError::InvalidDeadline),
                    Some(d) => d,
                };
                next_id += 1;
                let dependencies = change.dependencies.clone().unwrap_or(Vec::new(env));
                dag::assert_valid_dependencies(env, &working, next_id, &dependencies)?;
                working.set(
                    next_id,
                    Node {
                        id: next_id,
                        payee,
                        amount,
                        funded_amount: amount,
                        deadline,
                        dependencies,
                        status: NodeStatus::Funded,
                        delivered_at: 0,
                        meta_hash: change.meta_hash.clone(),
                        evidence_hash: None,
                    },
                );
            }
            Some(t) => {
                if contains_u64(&seen_targets, t) || change.payee.is_some() {
                    return Err(AdendaError::InvalidChange);
                }
                let mut stored = working.get(t).ok_or(AdendaError::NodeNotFound)?;
                if matches!(stored.status, NodeStatus::Released | NodeStatus::Cancelled) {
                    return Err(AdendaError::InvalidChange);
                }
                if change.amount.is_none()
                    && change.deadline.is_none()
                    && change.dependencies.is_none()
                    && change.meta_hash.is_none()
                {
                    return Err(AdendaError::InvalidChange);
                }
                if let Some(a) = change.amount
                    && a <= 0
                {
                    return Err(AdendaError::InvalidAmount);
                }
                if let Some(d) = change.deadline
                    && d <= now
                {
                    return Err(AdendaError::InvalidDeadline);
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
