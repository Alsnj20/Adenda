use soroban_sdk::{Env, Map};

use crate::core::types::Node;
use crate::error::AdendaError;
use crate::storage::keys::{DataKey, bump_persistent};

pub fn get(env: &Env, project_id: u64, node_id: u64) -> Result<Node, AdendaError> {
    let key = DataKey::Node(project_id, node_id);
    let n: Node = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(AdendaError::NodeNotFound)?;
    bump_persistent(env, &key);
    Ok(n)
}

pub fn set(env: &Env, project_id: u64, node: &Node) {
    let key = DataKey::Node(project_id, node.id);
    env.storage().persistent().set(&key, node);
    bump_persistent(env, &key);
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
