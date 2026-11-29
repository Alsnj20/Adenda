use soroban_sdk::Env;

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
