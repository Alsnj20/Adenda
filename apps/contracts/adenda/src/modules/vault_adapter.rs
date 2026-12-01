//! Financial port implementing the Bell (Protocol 30 / CAP-84) Push+Claim vault.
//!
//! Funds arrive via classic/SAC transfers into `C_adenda` (e.g. from a CAP-84
//! MuxedAddress push). Claim endpoints verify that the contract's live SAC
//! balance covers all previously allocated liabilities plus the new claim,
//! preventing double-claiming across projects or amendments.

use soroban_sdk::{Address, Env, token};

use crate::error::AdendaError;
use crate::storage;

pub fn balance(env: &Env, token: &Address) -> i128 {
    token::Client::new(env, token).balance(&env.current_contract_address())
}

pub fn unallocated(env: &Env, token: &Address) -> i128 {
    balance(env, token).saturating_sub(storage::project::get_allocated(env, token))
}

pub fn claim_push(env: &Env, token: &Address, amount: i128) -> Result<(), AdendaError> {
    if amount <= 0 {
        return Err(AdendaError::InvalidAmount);
    }
    let needed = storage::project::get_allocated(env, token)
        .checked_add(amount)
        .ok_or(AdendaError::InvalidAmount)?;
    if balance(env, token) < needed {
        return Err(AdendaError::VaultUnderfunded);
    }
    storage::project::add_allocated(env, token, amount)?;
    Ok(())
}

pub fn pay(env: &Env, token: &Address, to: &Address, amount: i128) -> Result<(), AdendaError> {
    if amount <= 0 {
        return Ok(());
    }
    storage::project::sub_allocated(env, token, amount)?;
    token::Client::new(env, token).transfer(&env.current_contract_address(), to, &amount);
    Ok(())
}

pub fn refund(env: &Env, token: &Address, to: &Address, amount: i128) -> Result<(), AdendaError> {
    pay(env, token, to, amount)
}
