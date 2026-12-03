use soroban_sdk::Env;

use crate::core::types::{Project, ProjectVersion};
use crate::error::AdendaError;
use crate::storage::keys::{DataKey, bump_instance, bump_persistent};

pub fn get_project_count(env: &Env) -> u64 {
    bump_instance(env);
    let key = DataKey::Counter;
    if let Some(count) = env.storage().persistent().get(&key) {
        bump_persistent(env, &key);
        count
    } else {
        0
    }
}

pub fn next_project_id(env: &Env) -> u64 {
    let key = DataKey::Counter;
    let cur: u64 = env.storage().persistent().get(&key).unwrap_or(0);
    let next = cur + 1;
    env.storage().persistent().set(&key, &next);
    bump_persistent(env, &key);
    bump_instance(env);
    next
}

pub fn get(env: &Env, project_id: u64) -> Result<Project, AdendaError> {
    bump_instance(env);
    let key = DataKey::Project(project_id);
    let proj: Project = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(AdendaError::ProjectNotFound)?;
    bump_persistent(env, &key);
    Ok(proj)
}

pub fn get_active(env: &Env, project_id: u64) -> Result<Project, AdendaError> {
    let project = get(env, project_id)?;
    if project.completed {
        return Err(AdendaError::InvalidChange);
    }
    Ok(project)
}

pub fn set(env: &Env, project: &Project) {
    let key = DataKey::Project(project.id);
    env.storage().persistent().set(&key, project);
    bump_persistent(env, &key);
    bump_instance(env);
}

pub fn get_version(
    env: &Env,
    project_id: u64,
    version: u64,
) -> Result<ProjectVersion, AdendaError> {
    bump_instance(env);
    let key = DataKey::Version(project_id, version);
    let ver: ProjectVersion = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(AdendaError::ProjectNotFound)?;
    bump_persistent(env, &key);
    Ok(ver)
}

pub fn save_version(env: &Env, project_id: u64, version: &ProjectVersion) {
    let key = DataKey::Version(project_id, version.version);
    env.storage().persistent().set(&key, version);
    bump_persistent(env, &key);
    bump_instance(env);
}

pub fn get_project_allocated(env: &Env, project_id: u64) -> i128 {
    bump_instance(env);
    let key = DataKey::ProjectAllocated(project_id);
    if let Some(val) = env.storage().persistent().get(&key) {
        bump_persistent(env, &key);
        val
    } else {
        0
    }
}

pub fn add_project_allocated(
    env: &Env,
    project_id: u64,
    amount: i128,
) -> Result<i128, AdendaError> {
    let current = get_project_allocated(env, project_id);
    let next = current
        .checked_add(amount)
        .ok_or(AdendaError::InvalidAmount)?;
    let key = DataKey::ProjectAllocated(project_id);
    env.storage().persistent().set(&key, &next);
    bump_persistent(env, &key);
    bump_instance(env);
    Ok(next)
}

pub fn sub_project_allocated(
    env: &Env,
    project_id: u64,
    amount: i128,
) -> Result<i128, AdendaError> {
    let current = get_project_allocated(env, project_id);
    if current < amount {
        return Err(AdendaError::ProjectUnderfunded);
    }
    let next = current
        .checked_sub(amount)
        .ok_or(AdendaError::ProjectUnderfunded)?;
    let key = DataKey::ProjectAllocated(project_id);
    env.storage().persistent().set(&key, &next);
    bump_persistent(env, &key);
    bump_instance(env);
    Ok(next)
}
