use soroban_sdk::{Env, Map};

use crate::core::types::Node;
use crate::error::AdendaError;
use crate::storage::keys::DataKey;

pub fn get(env: &Env, project_id: u64, node_id: u64) -> Result<Node, AdendaError> {
    env.storage()
        .persistent()
        .get(&DataKey::Node(project_id, node_id))
        .ok_or(AdendaError::NodeNotFound)
}

pub fn set(env: &Env, project_id: u64, node: &Node) {
    env.storage()
        .persistent()
        .set(&DataKey::Node(project_id, node.id), node);
}

/// Nodes are never deleted (cancelled nodes are retained), so ids 1..=count always enumerate the full set.
pub fn load_all(
    env: &Env,
    project_id: u64,
    node_count: u64,
) -> Result<Map<u64, Node>, AdendaError> {
    let mut out: Map<u64, Node> = Map::new(env);
    for id in 1..=node_count {
        out.set(id, get(env, project_id, id)?);
    }
    Ok(out)
}
