use soroban_sdk::{Address, Env, token};

use crate::error::AdendaError;
use crate::storage::{project, vault};

pub fn balance(env: &Env, token: &Address) -> i128 {
    token::Client::new(env, token).balance(&env.current_contract_address())
}

pub fn unallocated(env: &Env, token: &Address) -> i128 {
    balance(env, token).saturating_sub(vault::get_allocated(env, token))
}

pub fn claim_push(
    env: &Env,
    project_id: u64,
    token: &Address,
    amount: i128,
) -> Result<(), AdendaError> {
    if amount <= 0 {
        return Err(AdendaError::InvalidAmount);
    }
    let needed = vault::get_allocated(env, token)
        .checked_add(amount)
        .ok_or(AdendaError::InvalidAmount)?;
    if balance(env, token) < needed {
        return Err(AdendaError::VaultUnderfunded);
    }
    vault::add_allocated(env, token, amount)?;
    project::add_project_allocated(env, project_id, amount)?;
    Ok(())
}

pub fn pay(
    env: &Env,
    project_id: u64,
    token: &Address,
    to: &Address,
    amount: i128,
) -> Result<(), AdendaError> {
    if amount <= 0 {
        return Ok(());
    }
    project::sub_project_allocated(env, project_id, amount)?;
    vault::sub_allocated(env, token, amount)?;
    token::Client::new(env, token).transfer(&env.current_contract_address(), to, &amount);
    Ok(())
}

pub fn refund(
    env: &Env,
    project_id: u64,
    token: &Address,
    to: &Address,
    amount: i128,
) -> Result<(), AdendaError> {
    pay(env, project_id, token, to, amount)
}
