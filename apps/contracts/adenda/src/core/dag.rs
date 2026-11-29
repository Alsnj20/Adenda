use soroban_sdk::{Env, Map, Vec};

use crate::core::types::Node;
use crate::error::AdendaError;

/// DAG = Directed Acyclic Graph
fn contains(list: &Vec<u64>, value: u64) -> bool {
    for i in 0..list.len() {
        if list.get(i) == Some(value) {
            return true;
        }
    }
    false
}

/// Returns true if `to` is reachable from `from` by following dependency
/// edges. Uses iterative depth-first traversal with an explicit stack.
pub fn has_path(env: &Env, nodes: &Map<u64, Node>, from: u64, to: u64) -> bool {
    let mut visited: Vec<u64> = Vec::new(env);
    let mut stack: Vec<u64> = Vec::new(env);
    stack.push_back(from);
    while stack.len() > 0 {
        let Some(cur) = stack.pop_back() else {
            break;
        };
        if cur == to {
            return true;
        }
        if contains(&visited, cur) {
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

/// Validates a dependency list before it is applied: every id must exist, and
/// no entry may reach back to `node_id`, which keeps the graph acyclic.
pub fn assert_valid_dependencies(
    env: &Env,
    nodes: &Map<u64, Node>,
    node_id: u64,
    dependencies: &Vec<u64>,
) -> Result<(), AdendaError> {
    for dependency in dependencies.iter() {
        if dependency == node_id {
            return Err(AdendaError::CycleDetected);
        }
        if nodes.get(dependency).is_none() {
            return Err(AdendaError::DependencyNotFound);
        }
        if has_path(env, nodes, dependency, node_id) {
            return Err(AdendaError::CycleDetected);
        }
    }
    Ok(())
}
