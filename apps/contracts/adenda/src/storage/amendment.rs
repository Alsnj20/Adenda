use soroban_sdk::Env;

use crate::core::types::Amendment;
use crate::error::AdendaError;
use crate::storage::keys::DataKey;

pub fn get(env: &Env, project_id: u64, amendment_id: u64) -> Result<Amendment, AdendaError> {
    env.storage()
        .persistent()
        .get(&DataKey::Amendment(project_id, amendment_id))
        .ok_or(AdendaError::AmendmentNotFound)
}

pub fn set(env: &Env, prop: &Amendment) {
    env.storage().persistent().set(
        &DataKey::Amendment(prop.project_id, prop.id),
        prop,
    );
}
