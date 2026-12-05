use soroban_sdk::{Env, Map, Vec};

use crate::core::dag;
use crate::core::types::{Node, NodeChange, NodeStatus};
use crate::core::utils::contains_u64;
use crate::error::AdendaError;

const CREATE_SENTINEL: u64 = u64::MAX;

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
