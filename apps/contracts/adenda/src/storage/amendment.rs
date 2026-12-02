use soroban_sdk::Env;

use crate::core::types::Amendment;
use crate::error::AdendaError;
use crate::storage::keys::{DataKey, bump_instance, bump_persistent};

pub fn get(env: &Env, project_id: u64, amendment_id: u64) -> Result<Amendment, AdendaError> {
    bump_instance(env);
    let key = DataKey::Amendment(project_id, amendment_id);
    let prop: Amendment = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(AdendaError::AmendmentNotFound)?;
    bump_persistent(env, &key);
    Ok(prop)
}

pub fn set(env: &Env, prop: &Amendment) {
    let key = DataKey::Amendment(prop.project_id, prop.id);
    env.storage().persistent().set(&key, prop);
    bump_persistent(env, &key);
    bump_instance(env);
}
