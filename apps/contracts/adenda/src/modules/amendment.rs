use soroban_sdk::{Address, BytesN, Env, Vec};

use crate::core::impact;
use crate::core::propagation;
use crate::core::types::{Amendment, NodeChange};
use crate::core::utils::contains_address;
use crate::error::AdendaError;
use crate::events;
use crate::modules::amendment_apply::try_execute;
use crate::modules::amendment_validate::validate_changes;
use crate::modules::vault_adapter;
use crate::storage::{amendment, config, node, project};

pub fn create_amendment(
    env: &Env,
    project_id: u64,
    changes: Vec<NodeChange>,
    meta_hash: Option<BytesN<32>>,
) -> Result<u64, AdendaError> {
    let mut proj = project::get(env, project_id)?;
    proj.admin.require_auth();
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    if proj.pending_amendment_id.is_some() {
        return Err(AdendaError::PendingAmendmentExists);
    }
    if changes.is_empty() {
        return Err(AdendaError::InvalidChange);
    }
    let nodes = node::load_all(env, project_id, proj.node_count)?;
    validate_changes(env, &nodes, &changes)?;

    let report = impact::simulate(env, &nodes, &changes)?;
    let mut signers = propagation::required_signers(env, &proj.funder, &nodes, &report.affected)?;
    for change in changes.iter() {
        if change.target.is_none() {
            let payee = change.payee.clone().ok_or(AdendaError::InvalidChange)?;
            if !contains_address(&signers, &payee) {
                signers.push_back(payee);
            }
        }
    }

    proj.amendment_count += 1;
    let aid = proj.amendment_count;
    proj.pending_amendment_id = Some(aid);
    project::set(env, &proj);
    amendment::set(
        env,
        &Amendment {
            id: aid,
            project_id,
            base_version: proj.version,
            changes,
            required_signers: signers.clone(),
            signatures: Vec::new(env),
            required_funding: report.required_funding,
            funded_so_far: 0,
            meta_hash,
            executed: false,
        },
    );
    events::amendment::created(env, project_id, aid, &signers, report.required_funding);
    Ok(aid)
}

pub fn sign_amendment(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
    signer: Address,
) -> Result<bool, AdendaError> {
    let mut proj = project::get(env, project_id)?;
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    let mut prop = amendment::get(env, project_id, amendment_id)?;
    if prop.executed {
        return Err(AdendaError::AlreadyExecuted);
    }
    signer.require_auth();
    if !contains_address(&prop.required_signers, &signer) {
        return Err(AdendaError::NotRequiredSigner);
    }
    if contains_address(&prop.signatures, &signer) {
        return Err(AdendaError::AlreadySigned);
    }
    prop.signatures.push_back(signer.clone());
    events::amendment::signed(
        env,
        project_id,
        amendment_id,
        &signer,
        prop.signatures.len(),
    );
    try_execute(env, &mut proj, &mut prop)?;
    amendment::set(env, &prop);
    Ok(prop.executed)
}

pub fn claim_push_deposit(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
    amount: i128,
) -> Result<bool, AdendaError> {
    let mut proj = project::get(env, project_id)?;
    config::get_platform_admin(env).require_auth();
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    if amount <= 0 {
        return Err(AdendaError::InvalidAmount);
    }
    let mut prop = amendment::get(env, project_id, amendment_id)?;
    if prop.executed {
        return Err(AdendaError::AlreadyExecuted);
    }
    let new_total = prop
        .funded_so_far
        .checked_add(amount)
        .ok_or(AdendaError::InvalidAmount)?;
    if new_total > prop.required_funding {
        return Err(AdendaError::Overfunding);
    }

    vault_adapter::claim_push(env, project_id, &proj.token, amount)?;

    prop.funded_so_far = new_total;
    events::settlement::funds_locked(
        env,
        project_id,
        amendment_id,
        &env.current_contract_address(),
        amount,
        new_total,
    );
    try_execute(env, &mut proj, &mut prop)?;
    amendment::set(env, &prop);
    Ok(prop.executed)
}

pub fn cancel_amendment(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
    caller: Address,
) -> Result<i128, AdendaError> {
    let mut proj = project::get(env, project_id)?;
    caller.require_auth();
    if caller != proj.admin && caller != proj.funder {
        return Err(AdendaError::Unauthorized);
    }
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    let mut prop = amendment::get(env, project_id, amendment_id)?;
    if prop.executed {
        return Err(AdendaError::AlreadyExecuted);
    }
    let refunded = prop.funded_so_far;
    prop.funded_so_far = 0;
    prop.executed = true;
    amendment::set(env, &prop);

    if proj.pending_amendment_id == Some(amendment_id) {
        proj.pending_amendment_id = None;
        project::set(env, &proj);
    }
    if refunded > 0 {
        vault_adapter::refund(env, project_id, &proj.token, &proj.funder, refunded)?;
    }
    events::amendment::cancelled(env, project_id, amendment_id, refunded);
    Ok(refunded)
}
