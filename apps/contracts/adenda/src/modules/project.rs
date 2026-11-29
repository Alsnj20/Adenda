use soroban_sdk::{Address, Env, Vec};

use crate::core::dag;
use crate::core::types::{Node, NodeStatus, Project, ProjectVersion};
use crate::error::AdendaError;
use crate::storage::{node, project};

pub fn create_project(env: &Env, admin: Address, funder: Address) -> u64 {
    admin.require_auth();
    let id = project::next_project_id(env);
    project::set(
        env,
        &Project {
            id,
            admin,
            funder,
            version: 1,
            node_count: 0,
            amendment_count: 0,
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
    if amount <= 0 {
        return Err(AdendaError::InvalidAmount);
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

pub fn approve_node(env: &Env, project_id: u64, node_id: u64) -> Result<(), AdendaError> {
    let proj = project::get(env, project_id)?;
    proj.admin.require_auth();
    let mut target = node::get(env, project_id, node_id)?;
    match target.status {
        NodeStatus::Draft | NodeStatus::Funded => {}
        _ => return Err(AdendaError::NotApprovable),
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
