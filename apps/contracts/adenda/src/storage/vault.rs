use soroban_sdk::{Address, Env};

use crate::error::AdendaError;
use crate::storage::keys::{DataKey, bump_instance, bump_persistent};

pub fn get_allocated(env: &Env, token: &Address) -> i128 {
    bump_instance(env);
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
    bump_instance(env);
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
    bump_instance(env);
    Ok(next)
}
