use soroban_sdk::{Env, Vec};

use crate::core::types::{Node, NodeStatus, PayoutMode};
use crate::core::utils::contains_u64;
use crate::error::AdendaError;
use crate::events;
use crate::modules::vault_adapter;
use crate::storage::{amendment, config, node, project};

fn split_fee(amount: i128, fee_bps: u32) -> Result<(i128, i128), AdendaError> {
    let fee = amount
        .checked_mul(fee_bps as i128)
        .ok_or(AdendaError::InvalidAmount)?
        / 10_000;
    let net = amount.checked_sub(fee).ok_or(AdendaError::InvalidAmount)?;
    Ok((net, fee))
}

pub fn release_batch(env: &Env, project_id: u64, node_ids: Vec<u64>) -> Result<(), AdendaError> {
    let proj = project::get(env, project_id)?;
    if proj.cancelled || node_ids.is_empty() {
        return Err(AdendaError::InvalidChange);
    }

    if proj.payout_mode == PayoutMode::AllOrNothing {
        for id in 1..=proj.node_count {
            let n = node::get(env, project_id, id)?;
            if !matches!(
                n.status,
                NodeStatus::Approved | NodeStatus::Released | NodeStatus::Cancelled
            ) {
                return Err(AdendaError::AllDeliverablesRequired);
            }
        }
    }

    let mut seen: Vec<u64> = Vec::new(env);
    let mut targets: Vec<Node> = Vec::new(env);
    let mut total_amount: i128 = 0;
    for id in node_ids.iter() {
        if contains_u64(&seen, id) {
            return Err(AdendaError::InvalidChange);
        }
        let n = node::get(env, project_id, id)?;
        if !matches!(n.status, NodeStatus::Approved) || n.funded_amount < n.amount {
            return Err(AdendaError::NotApprovable);
        }
        total_amount = total_amount
            .checked_add(n.amount)
            .ok_or(AdendaError::InvalidAmount)?;
        seen.push_back(id);
        targets.push_back(n);
    }

    let cfg = config::get_config(env);
    let mut total_fee: i128 = 0;
    for mut n in targets.iter() {
        let (net, fee) = split_fee(n.amount, cfg.fee_bps)?;
        n.status = NodeStatus::Released;
        node::set(env, project_id, &n);
        vault_adapter::pay(env, project_id, &proj.token, &n.payee, net)?;
        total_fee = total_fee
            .checked_add(fee)
            .ok_or(AdendaError::InvalidAmount)?;
    }

    if total_fee > 0 {
        vault_adapter::pay(env, project_id, &proj.token, &cfg.treasury, total_fee)?;
    }

    events::settlement::batch_released(env, project_id, node_ids, total_amount, total_fee);
    Ok(())
}

pub fn cancel_project(env: &Env, project_id: u64, by_arbiter: bool) -> Result<i128, AdendaError> {
    let mut proj = project::get(env, project_id)?;
    if by_arbiter {
        match &proj.arbiter {
            Some(arb) => arb.require_auth(),
            None => return Err(AdendaError::Unauthorized),
        }
    } else {
        proj.admin.require_auth();
        proj.funder.require_auth();
    }
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }

    if !by_arbiter {
        for id in 1..=proj.node_count {
            let n = node::get(env, project_id, id)?;
            if matches!(n.status, NodeStatus::Delivered | NodeStatus::Disputed) {
                return Err(AdendaError::ActiveDeliveryOrDispute);
            }
        }
    }

    let mut refundable: i128 = 0;
    if let Some(aid) = proj.pending_amendment_id {
        let mut prop = amendment::get(env, project_id, aid)?;
        if !prop.executed {
            refundable = refundable
                .checked_add(prop.funded_so_far)
                .ok_or(AdendaError::InvalidAmount)?;
            prop.funded_so_far = 0;
            prop.executed = true;
            amendment::set(env, &prop);
        }
        proj.pending_amendment_id = None;
    }

    proj.cancelled = true;
    project::set(env, &proj);

    let cfg = config::get_config(env);
    let mut total_fee: i128 = 0;
    for id in 1..=proj.node_count {
        let mut n = node::get(env, project_id, id)?;
        match n.status {
            NodeStatus::Released | NodeStatus::Cancelled => {}
            NodeStatus::Approved if n.funded_amount >= n.amount => {
                let (net, fee) = split_fee(n.amount, cfg.fee_bps)?;
                n.status = NodeStatus::Released;
                node::set(env, project_id, &n);
                vault_adapter::pay(env, project_id, &proj.token, &n.payee, net)?;
                total_fee = total_fee
                    .checked_add(fee)
                    .ok_or(AdendaError::InvalidAmount)?;
            }
            _ => {
                refundable = refundable
                    .checked_add(n.funded_amount)
                    .ok_or(AdendaError::InvalidAmount)?;
                n.funded_amount = 0;
                n.delivered_at = 0;
                n.evidence_hash = None;
                n.status = NodeStatus::Cancelled;
                node::set(env, project_id, &n);
            }
        }
    }

    if total_fee > 0 {
        vault_adapter::pay(env, project_id, &proj.token, &cfg.treasury, total_fee)?;
    }
    if refundable > 0 {
        vault_adapter::refund(env, project_id, &proj.token, &proj.funder, refundable)?;
    }
    events::settlement::project_cancelled(env, project_id, refundable);
    Ok(refundable)
}
