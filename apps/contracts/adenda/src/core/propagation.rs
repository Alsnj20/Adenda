use soroban_sdk::{Address, Env, Map, Vec};

use crate::core::types::Node;
use crate::core::utils::{contains_address, contains_u64};
use crate::error::AdendaError;

pub fn collect_affected(env: &Env, nodes: &Map<u64, Node>, seeds: &Vec<u64>) -> Vec<u64> {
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
