use soroban_sdk::{Address, Env};

use crate::core::types::{Project, ProjectVersion};
use crate::error::AdendaError;
use crate::storage::keys::{DataKey, bump_instance, bump_persistent};

pub fn set_config(env: &Env, platform_admin: &Address, usdc: &Address) {
    env.storage()
        .instance()
        .set(&DataKey::PlatformAdmin, platform_admin);
    env.storage().instance().set(&DataKey::UsdcToken, usdc);
    bump_instance(env);
}

pub fn get_platform_admin(env: &Env) -> Address {
    bump_instance(env);
    env.storage()
        .instance()
        .get(&DataKey::PlatformAdmin)
        .expect("platform_admin not initialized")
}

pub fn get_usdc(env: &Env) -> Address {
    bump_instance(env);
    env.storage()
        .instance()
        .get(&DataKey::UsdcToken)
        .expect("usdc token not initialized")
}

pub fn get_project_count(env: &Env) -> u64 {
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
    let key = DataKey::Project(project_id);
    let proj: Project = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(AdendaError::ProjectNotFound)?;
    bump_persistent(env, &key);
    Ok(proj)
}

pub fn set(env: &Env, project: &Project) {
    let key = DataKey::Project(project.id);
    env.storage().persistent().set(&key, project);
    bump_persistent(env, &key);
    bump_instance(env);
}

pub fn save_version(env: &Env, project_id: u64, version: &ProjectVersion) {
    let key = DataKey::Version(project_id, version.version);
    env.storage().persistent().set(&key, version);
    bump_persistent(env, &key);
}

pub fn get_allocated(env: &Env, token: &Address) -> i128 {
    let key = DataKey::AllocatedTotal(token.clone());
    if let Some(val) = env.storage().persistent().get(&key) {
        bump_persistent(env, &key);
        val
    } else {
        0
    }
}

pub fn add_allocated(env: &Env, token: &Address, amount: i128) -> Result<i128, AdendaError> {
    let current = get_allocated(env, token);
    let next = current
        .checked_add(amount)
        .ok_or(AdendaError::InvalidAmount)?;
    let key = DataKey::AllocatedTotal(token.clone());
    env.storage().persistent().set(&key, &next);
    bump_persistent(env, &key);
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
    let key = DataKey::AllocatedTotal(token.clone());
    env.storage().persistent().set(&key, &next);
    bump_persistent(env, &key);
    Ok(next)
}
