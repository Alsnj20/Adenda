use soroban_sdk::{Address, Env, Map, Vec};

use crate::core::types::Node;
use crate::error::AdendaError;

fn contains_u64(list: &Vec<u64>, value: u64) -> bool {
    for i in 0..list.len() {
        if list.get(i) == Some(value) {
            return true;
        }
    }
    false
}

pub fn contains_address(list: &Vec<Address>, value: &Address) -> bool {
    for i in 0..list.len() {
        if let Some(a) = list.get(i) {
            if a == *value {
                return true;
            }
        }
    }
    false
}

/// Returns the seed nodes plus all nodes downstream of them. Repeats the scan
/// until the set stabilizes, so transitive dependents are included.
pub fn collect_affected(
    env: &Env,
    nodes: &Map<u64, Node>,
    seeds: &Vec<u64>,
) -> Vec<u64> {
    let mut affected: Vec<u64> = Vec::new(env);
    for s in seeds.iter() {
        if !contains_u64(&affected, s) {
            affected.push_back(s);
        }
    }
    loop {
        let mut grown = false;
        for id in nodes.keys().iter() {
            if contains_u64(&affected, id) {
                continue;
            }
            if let Some(node) = nodes.get(id) {
                for dependency in node.dependencies.iter() {
                    if contains_u64(&affected, dependency) {
                        affected.push_back(id);
                        grown = true;
                        break;
                    }
                }
            }
        }
        if !grown {
            break;
        }
    }
    affected
}

/// Returns the required signers: the funder plus one payee per affected
/// node, deduplicated.
pub fn required_signers(
    env: &Env,
    funder: &Address,
    nodes: &Map<u64, Node>,
    affected: &Vec<u64>,
) -> Result<Vec<Address>, AdendaError> {
    let mut signers: Vec<Address> = Vec::new(env);
    signers.push_back(funder.clone());
    for id in affected.iter() {
        let node = nodes.get(id).ok_or(AdendaError::NodeNotFound)?;
        if !contains_address(&signers, &node.payee) {
            signers.push_back(node.payee.clone());
        }
    }
    Ok(signers)
}
