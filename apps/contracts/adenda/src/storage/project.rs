use soroban_sdk::{Address, Env};

use crate::core::types::{Project, ProjectVersion};
use crate::error::AdendaError;
use crate::storage::keys::DataKey;

pub fn next_project_id(env: &Env) -> u64 {
    let cur: u64 = env
        .storage()
        .persistent()
        .get(&DataKey::Counter)
        .unwrap_or(0);
    let next = cur + 1;
    env.storage()
        .persistent()
        .set(&DataKey::Counter, &next);
    next
}

pub fn get(env: &Env, project_id: u64) -> Result<Project, AdendaError> {
    env.storage()
        .persistent()
        .get(&DataKey::Project(project_id))
        .ok_or(AdendaError::ProjectNotFound)
}

pub fn set(env: &Env, project: &Project) {
    env.storage()
        .persistent()
        .set(&DataKey::Project(project.id), project);
}

pub fn save_version(env: &Env, project_id: u64, version: &ProjectVersion) {
    env.storage().persistent().set(
        &DataKey::Version(project_id, version.version),
        version,
    );
}

pub fn get_allocated(env: &Env, token: &Address) -> i128 {
    env.storage()
        .persistent()
        .get(&DataKey::AllocatedTotal(token.clone()))
        .unwrap_or(0)
}

pub fn add_allocated(env: &Env, token: &Address, amount: i128) -> Result<i128, AdendaError> {
    let current = get_allocated(env, token);
    let next = current
        .checked_add(amount)
        .ok_or(AdendaError::InvalidAmount)?;
    env.storage()
        .persistent()
        .set(&DataKey::AllocatedTotal(token.clone()), &next);
    Ok(next)
}

pub fn sub_allocated(env: &Env, token: &Address, amount: i128) -> Result<i128, AdendaError> {
    let current = get_allocated(env, token);
    let next = current
        .checked_sub(amount)
        .ok_or(AdendaError::InvalidAmount)?;
    if next < 0 {
        return Err(AdendaError::InvalidAmount);
    }
    env.storage()
        .persistent()
        .set(&DataKey::AllocatedTotal(token.clone()), &next);
    Ok(next)
}
