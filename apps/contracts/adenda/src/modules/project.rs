use soroban_sdk::{Address, BytesN, Env, Vec};

use crate::core::dag;
use crate::core::types::{Node, NodeStatus, PayoutMode, Project, ProjectVersion};
use crate::error::AdendaError;
use crate::events;
use crate::modules::vault_adapter;
use crate::storage::{config, node, project};

pub fn init(env: &Env, platform_admin: Address, usdc: Address, treasury: Address, fee_bps: u32) {
    config::set_config(env, &platform_admin, &usdc, &treasury, fee_bps);
}

pub fn create_project(
    env: &Env,
    admin: Address,
    funder: Address,
    arbiter: Option<Address>,
    payout_mode: PayoutMode,
    meta_hash: Option<BytesN<32>>,
) -> Result<u64, AdendaError> {
    admin.require_auth();
    if let Some(ref arb) = arbiter
        && (*arb == admin || *arb == funder)
    {
        return Err(AdendaError::InvalidChange);
    }
    let token = config::get_usdc(env);
    let id = project::next_project_id(env);
    project::set(
        env,
        &Project {
            id,
            admin: admin.clone(),
            funder: funder.clone(),
            arbiter: arbiter.clone(),
            token,
            payout_mode,
            version: 1,
            node_count: 0,
            amendment_count: 0,
            pending_amendment_id: None,
            meta_hash: meta_hash.clone(),
            cancelled: false,
            completed: false,
        },
    );
    project::save_version(
        env,
        id,
        &ProjectVersion {
            version: 1,
            budget: 0,
            max_deadline: 0,
            ledger: env.ledger().sequence(),
        },
    );
    events::project::created(env, id, &admin, &funder, &arbiter, &meta_hash);
    Ok(id)
}

pub fn add_node(
    env: &Env,
    project_id: u64,
    payee: Address,
    amount: i128,
    deadline: u64,
    dependencies: Vec<u64>,
    meta_hash: Option<BytesN<32>>,
) -> Result<u64, AdendaError> {
    let mut proj = project::get_active(env, project_id)?;
    proj.admin.require_auth();
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    if proj.arbiter.as_ref() == Some(&payee) {
        return Err(AdendaError::InvalidChange);
    }
    if proj.version != 1 || proj.amendment_count != 0 {
        return Err(AdendaError::GenesisLocked);
    }
    if amount <= 0 {
        return Err(AdendaError::InvalidAmount);
    }
    if deadline <= env.ledger().timestamp() {
        return Err(AdendaError::InvalidDeadline);
    }
    let mut v1 = project::get_version(env, project_id, 1)?;
    v1.budget = v1
        .budget
        .checked_add(amount)
        .ok_or(AdendaError::InvalidAmount)?;
    if deadline > v1.max_deadline {
        v1.max_deadline = deadline;
    }
    v1.ledger = env.ledger().sequence();

    let nodes = node::load_all(env, project_id, proj.node_count)?;
    let new_id = proj.node_count + 1;
    dag::assert_valid_dependencies(env, &nodes, new_id, &dependencies)?;

    node::set(
        env,
        project_id,
        &Node {
            id: new_id,
            payee: payee.clone(),
            amount,
            funded_amount: 0,
            deadline,
            dependencies,
            status: NodeStatus::Draft,
            delivered_at: 0,
            meta_hash: meta_hash.clone(),
            evidence_hash: None,
        },
    );
    proj.node_count = new_id;
    project::set(env, &proj);
    project::save_version(env, project_id, &v1);
    events::project::node_added(
        env, project_id, new_id, &payee, amount, deadline, &meta_hash,
    );
    Ok(new_id)
}

pub fn claim_node_deposit(
    env: &Env,
    project_id: u64,
    node_id: u64,
    amount: i128,
) -> Result<NodeStatus, AdendaError> {
    let proj = project::get_active(env, project_id)?;
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    if amount <= 0 {
        return Err(AdendaError::InvalidAmount);
    }
    let mut target = node::get(env, project_id, node_id)?;
    if matches!(target.status, NodeStatus::Released | NodeStatus::Cancelled) {
        return Err(AdendaError::InvalidChange);
    }
    let new_funded = target
        .funded_amount
        .checked_add(amount)
        .ok_or(AdendaError::InvalidAmount)?;
    if new_funded > target.amount {
        return Err(AdendaError::Overfunding);
    }

    vault_adapter::claim_push(env, project_id, &proj.token, amount)?;

    target.funded_amount = new_funded;
    if target.funded_amount == target.amount && target.status == NodeStatus::Draft {
        target.status = NodeStatus::Funded;
    }
    node::set(env, project_id, &target);
    events::project::node_funded(env, project_id, node_id, amount, target.funded_amount);
    Ok(target.status)
}

pub(crate) fn assert_dependencies_approved(
    env: &Env,
    project_id: u64,
    dependencies: &Vec<u64>,
) -> Result<(), AdendaError> {
    for dependency in dependencies.iter() {
        let dependency_node =
            node::get(env, project_id, dependency).map_err(|_| AdendaError::DependencyNotFound)?;
        match dependency_node.status {
            NodeStatus::Approved | NodeStatus::Released => {}
            _ => return Err(AdendaError::DependencyNotApproved),
        }
    }
    Ok(())
}

pub fn approve_node(
    env: &Env,
    project_id: u64,
    node_id: u64,
    approver: Address,
) -> Result<(), AdendaError> {
    let proj = project::get_active(env, project_id)?;
    approver.require_auth();
    if approver != proj.funder && proj.arbiter.as_ref() != Some(&approver) {
        return Err(AdendaError::Unauthorized);
    }
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    let mut target = node::get(env, project_id, node_id)?;
    if !matches!(
        target.status,
        NodeStatus::Funded | NodeStatus::Delivered | NodeStatus::Disputed
    ) || target.funded_amount < target.amount
    {
        return Err(AdendaError::NotApprovable);
    }
    assert_dependencies_approved(env, project_id, &target.dependencies)?;
    target.status = NodeStatus::Approved;
    node::set(env, project_id, &target);
    events::project::node_approved(env, project_id, node_id, &approver);
    Ok(())
}
