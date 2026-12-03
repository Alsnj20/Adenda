use soroban_sdk::{BytesN, Env};

use crate::core::types::{NodeStatus, REVIEW_WINDOW_SECS};
use crate::error::AdendaError;
use crate::events;
use crate::modules::project::assert_dependencies_approved;
use crate::storage::{node, project};

pub fn submit_delivery(
    env: &Env,
    project_id: u64,
    node_id: u64,
    evidence_hash: Option<BytesN<32>>,
) -> Result<u64, AdendaError> {
    let proj = project::get_active(env, project_id)?;
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    let mut target = node::get(env, project_id, node_id)?;
    target.payee.require_auth();
    if !matches!(target.status, NodeStatus::Funded | NodeStatus::Disputed) {
        return Err(AdendaError::NotApprovable);
    }
    assert_dependencies_approved(env, project_id, &target.dependencies)?;

    let delivered_at = env.ledger().timestamp();
    let review_deadline = delivered_at
        .checked_add(REVIEW_WINDOW_SECS)
        .ok_or(AdendaError::InvalidAmount)?;

    target.status = NodeStatus::Delivered;
    target.delivered_at = delivered_at;
    target.evidence_hash = evidence_hash.clone();
    node::set(env, project_id, &target);
    events::delivery::submitted(
        env,
        project_id,
        node_id,
        delivered_at,
        review_deadline,
        &evidence_hash,
    );
    Ok(review_deadline)
}

pub fn finalize_delivery(env: &Env, project_id: u64, node_id: u64) -> Result<(), AdendaError> {
    let proj = project::get_active(env, project_id)?;
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    let mut target = node::get(env, project_id, node_id)?;
    if !matches!(target.status, NodeStatus::Delivered) {
        return Err(AdendaError::NotApprovable);
    }
    if env.ledger().timestamp() < target.delivered_at.saturating_add(REVIEW_WINDOW_SECS) {
        return Err(AdendaError::ReviewWindowActive);
    }
    assert_dependencies_approved(env, project_id, &target.dependencies)?;

    target.status = NodeStatus::Approved;
    node::set(env, project_id, &target);
    events::delivery::finalized(env, project_id, node_id);
    Ok(())
}

pub fn dispute_node(
    env: &Env,
    project_id: u64,
    node_id: u64,
    evidence_hash: Option<BytesN<32>>,
) -> Result<(), AdendaError> {
    let proj = project::get_active(env, project_id)?;
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    proj.funder.require_auth();
    let mut target = node::get(env, project_id, node_id)?;
    if !matches!(target.status, NodeStatus::Delivered) {
        return Err(AdendaError::NotApprovable);
    }
    if env.ledger().timestamp() >= target.delivered_at.saturating_add(REVIEW_WINDOW_SECS) {
        return Err(AdendaError::ReviewWindowExpired);
    }

    target.status = NodeStatus::Disputed;
    node::set(env, project_id, &target);
    events::delivery::disputed(env, project_id, node_id, &proj.funder, &evidence_hash);
    Ok(())
}

pub fn resolve_dispute(
    env: &Env,
    project_id: u64,
    node_id: u64,
    approve: bool,
) -> Result<NodeStatus, AdendaError> {
    let proj = project::get_active(env, project_id)?;
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    match &proj.arbiter {
        Some(arb) => arb.require_auth(),
        None => return Err(AdendaError::Unauthorized),
    }
    let mut target = node::get(env, project_id, node_id)?;
    if !matches!(target.status, NodeStatus::Disputed) {
        return Err(AdendaError::NotDisputed);
    }
    if approve {
        assert_dependencies_approved(env, project_id, &target.dependencies)?;
        target.status = NodeStatus::Approved;
    } else {
        target.status = NodeStatus::Funded;
        target.delivered_at = 0;
        target.evidence_hash = None;
    }
    node::set(env, project_id, &target);
    events::delivery::dispute_resolved(env, project_id, node_id, approve);
    Ok(target.status)
}
