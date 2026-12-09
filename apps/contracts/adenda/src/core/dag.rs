use soroban_sdk::{Env, Map, Vec};

use crate::core::types::{Node, NodeStatus};
use crate::core::utils::contains_u64;
use crate::error::AdendaError;

pub fn has_path(env: &Env, nodes: &Map<u64, Node>, from: u64, to: u64) -> bool {
    let mut visited: Vec<u64> = Vec::new(env);
    let mut stack: Vec<u64> = Vec::new(env);
    stack.push_back(from);
    while !stack.is_empty() {
        let Some(cur) = stack.pop_back() else {
            break;
        };
        if cur == to {
            return true;
        }
        if contains_u64(&visited, cur) {
            continue;
        }
        visited.push_back(cur);
        if let Some(node) = nodes.get(cur) {
            for dependency in node.dependencies.iter() {
                stack.push_back(dependency);
            }
        }
    }
    false
}

pub fn assert_valid_dependencies(
    env: &Env,
    nodes: &Map<u64, Node>,
    node_id: u64,
    dependencies: &Vec<u64>,
) -> Result<(), AdendaError> {
    let mut seen: Vec<u64> = Vec::new(env);
    for dependency in dependencies.iter() {
        if contains_u64(&seen, dependency) {
            return Err(AdendaError::InvalidChange);
        }
        if dependency == node_id {
            return Err(AdendaError::CycleDetected);
        }
        let dep_node = nodes
            .get(dependency)
            .ok_or(AdendaError::DependencyNotFound)?;
        if matches!(dep_node.status, NodeStatus::Cancelled) {
            return Err(AdendaError::InvalidChange);
        }
        if has_path(env, nodes, dependency, node_id) {
            return Err(AdendaError::CycleDetected);
        }
        seen.push_back(dependency);
    }
    Ok(())
}
