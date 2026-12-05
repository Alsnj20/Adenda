use soroban_sdk::{Address, Env, panic_with_error};

use crate::core::types::{ContractConfig, MAX_FEE_BPS};
use crate::error::AdendaError;
use crate::storage::keys::{DataKey, bump_instance};

pub fn set_config(
    env: &Env,
    platform_admin: &Address,
    usdc: &Address,
    treasury: &Address,
    fee_bps: u32,
) {
    if fee_bps > MAX_FEE_BPS {
        panic_with_error!(env, AdendaError::InvalidFeeBps);
    }
    env.storage()
        .instance()
        .set(&DataKey::PlatformAdmin, platform_admin);
    env.storage().instance().set(&DataKey::UsdcToken, usdc);
    env.storage().instance().set(&DataKey::Treasury, treasury);
    env.storage().instance().set(&DataKey::FeeBps, &fee_bps);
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

pub fn get_treasury(env: &Env) -> Address {
    bump_instance(env);
    env.storage()
        .instance()
        .get(&DataKey::Treasury)
        .expect("treasury not initialized")
}

pub fn get_fee_bps(env: &Env) -> u32 {
    bump_instance(env);
    env.storage()
        .instance()
        .get(&DataKey::FeeBps)
        .expect("fee_bps not initialized")
}

pub fn get_config(env: &Env) -> ContractConfig {
    ContractConfig {
        platform_admin: get_platform_admin(env),
        usdc: get_usdc(env),
        treasury: get_treasury(env),
        fee_bps: get_fee_bps(env),
    }
}
