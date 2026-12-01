use soroban_sdk::{Address, Env, Vec};

use crate::core::dag;
use crate::core::types::{Node, NodeStatus, Project, ProjectVersion};
use crate::error::AdendaError;
use crate::events;
use crate::modules::vault_adapter;
use crate::storage::{node, project};

pub fn init(env: &Env, platform_admin: Address, usdc: Address) {
    project::set_config(env, &platform_admin, &usdc);
}

pub fn create_project(
    env: &Env,
    admin: Address,
    funder: Address,
    arbiter: Option<Address>,
) -> u64 {
    admin.require_auth();
    let token = project::get_usdc(env);
    let id = project::next_project_id(env);
    project::set(
        env,
        &Project {
            id,
            admin,
            funder,
            arbiter,
            token,
            version: 1,
            node_count: 0,
            amendment_count: 0,
            cancelled: false,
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
    id
}

pub fn add_node(
    env: &Env,
    project_id: u64,
    payee: Address,
    amount: i128,
    deadline: u64,
    dependencies: Vec<u64>,
) -> Result<u64, AdendaError> {
    let mut proj = project::get(env, project_id)?;
    proj.admin.require_auth();
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    if amount <= 0 {
        return Err(AdendaError::InvalidAmount);
    }
    if deadline <= env.ledger().timestamp() {
        return Err(AdendaError::InvalidDeadline);
    }
    let nodes = node::load_all(env, project_id, proj.node_count)?;
    let new_id = proj.node_count + 1;
    dag::assert_valid_dependencies(env, &nodes, new_id, &dependencies)?;

    node::set(
        env,
        project_id,
        &Node {
            id: new_id,
            payee,
            amount,
            funded_amount: 0,
            deadline,
            dependencies,
            tranches: Vec::new(env),
            status: NodeStatus::Draft,
        },
    );
    proj.node_count = new_id;
    project::set(env, &proj);
    Ok(new_id)
}

pub fn claim_node_deposit(
    env: &Env,
    project_id: u64,
    node_id: u64,
    amount: i128,
) -> Result<NodeStatus, AdendaError> {
    let proj = project::get(env, project_id)?;
    project::get_platform_admin(env).require_auth();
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

    vault_adapter::claim_push(env, &proj.token, amount)?;

    target.funded_amount = new_funded;
    if target.funded_amount == target.amount && target.status == NodeStatus::Draft {
        target.status = NodeStatus::Funded;
    }
    node::set(env, project_id, &target);
    events::settlement::funds_locked(
        env,
        project_id,
        0,
        &env.current_contract_address(),
        amount,
        target.funded_amount,
    );
    Ok(target.status)
}

pub fn approve_node(
    env: &Env,
    project_id: u64,
    node_id: u64,
    approver: Address,
) -> Result<(), AdendaError> {
    let proj = project::get(env, project_id)?;
    approver.require_auth();
    if approver != proj.funder && proj.arbiter.as_ref() != Some(&approver) {
        return Err(AdendaError::Unauthorized);
    }
    if proj.cancelled {
        return Err(AdendaError::InvalidChange);
    }
    let mut target = node::get(env, project_id, node_id)?;
    if !matches!(target.status, NodeStatus::Funded) {
        return Err(AdendaError::NotApprovable);
    }
    for dependency in target.dependencies.iter() {
        let dependency_node =
            node::get(env, project_id, dependency).map_err(|_| AdendaError::DependencyNotFound)?;
        match dependency_node.status {
            NodeStatus::Approved | NodeStatus::Released => {}
            _ => return Err(AdendaError::DependencyNotApproved),
        }
    }
    target.status = NodeStatus::Approved;
    node::set(env, project_id, &target);
    Ok(())
}
