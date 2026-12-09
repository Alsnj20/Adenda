use soroban_sdk::{Env, Vec};

use crate::core::impact;
use crate::core::types::{
    Amendment, ContractConfig, Node, NodeChange, NodeStatus, Project, ProjectVersion,
    REVIEW_WINDOW_SECS,
};
use crate::core::views::{AmendmentImpact, NodeView, ProjectDashboard};
use crate::error::AdendaError;
use crate::modules::amendment_validate::validate_changes;
use crate::modules::vault_adapter;
use crate::storage::{amendment, config, node, project};

pub fn preview_impact(
    env: &Env,
    project_id: u64,
    changes: Vec<NodeChange>,
) -> Result<AmendmentImpact, AdendaError> {
    let proj = project::get(env, project_id)?;
    if proj.cancelled || changes.is_empty() {
        return Err(AdendaError::InvalidChange);
    }
    let nodes = node::load_all(env, project_id, proj.node_count)?;
    validate_changes(env, &nodes, &changes, &proj.arbiter)?;
    impact::simulate(env, &nodes, &changes)
}

pub fn get_dashboard(env: &Env, project_id: u64) -> Result<ProjectDashboard, AdendaError> {
    let proj = project::get(env, project_id)?;
    let nodes = node::load_all(env, project_id, proj.node_count)?;
    let mut budget: i128 = 0;
    let mut funded: i128 = 0;
    let mut at_risk: u32 = 0;
    let mut views: Vec<NodeView> = Vec::new(env);
    for id in nodes.keys().iter() {
        let n = nodes.get(id).ok_or(AdendaError::NodeNotFound)?;
        let blocked = if matches!(n.status, NodeStatus::Cancelled) {
            false
        } else {
            budget = budget
                .checked_add(n.amount)
                .ok_or(AdendaError::InvalidAmount)?;
            funded = funded
                .checked_add(n.funded_amount)
                .ok_or(AdendaError::InvalidAmount)?;
            let mut is_blocked = matches!(n.status, NodeStatus::Draft);
            for dependency in n.dependencies.iter() {
                match nodes.get(dependency) {
                    Some(d) if matches!(d.status, NodeStatus::Approved | NodeStatus::Released) => {}
                    _ => {
                        is_blocked = true;
                        break;
                    }
                }
            }
            if is_blocked
                || !matches!(
                    n.status,
                    NodeStatus::Approved | NodeStatus::Released | NodeStatus::Cancelled
                )
            {
                at_risk += 1;
            }
            is_blocked
        };
        let review_deadline = if matches!(n.status, NodeStatus::Delivered) {
            n.delivered_at.saturating_add(REVIEW_WINDOW_SECS)
        } else {
            0
        };
        views.push_back(NodeView {
            id: n.id,
            payee: n.payee.clone(),
            amount: n.amount,
            funded_amount: n.funded_amount,
            deadline: n.deadline,
            dependencies: n.dependencies.clone(),
            status: n.status.clone(),
            blocked,
            delivered_at: n.delivered_at,
            review_deadline,
            evidence_hash: n.evidence_hash.clone(),
        });
    }
    let coverage_bps: u32 = if budget <= 0 {
        10_000
    } else {
        let scaled = funded
            .checked_mul(10_000)
            .ok_or(AdendaError::InvalidAmount)?;
        (scaled / budget).min(10_000) as u32
    };
    let project_allocated = project::get_project_allocated(env, project_id);
    let vault_balance = vault_adapter::balance(env, &proj.token);
    let unallocated_vault = vault_adapter::unallocated(env, &proj.token);
    Ok(ProjectDashboard {
        project_id,
        version: proj.version,
        budget,
        funded,
        project_allocated,
        vault_balance,
        unallocated_vault,
        coverage_bps,
        at_risk,
        nodes: views,
    })
}

pub fn get_project(env: &Env, project_id: u64) -> Result<Project, AdendaError> {
    project::get(env, project_id)
}

pub fn get_node(env: &Env, project_id: u64, node_id: u64) -> Result<Node, AdendaError> {
    node::get(env, project_id, node_id)
}

pub fn get_version(
    env: &Env,
    project_id: u64,
    version: u64,
) -> Result<ProjectVersion, AdendaError> {
    project::get_version(env, project_id, version)
}

pub fn get_amendment(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
) -> Result<Amendment, AdendaError> {
    amendment::get(env, project_id, amendment_id)
}

pub fn get_project_allocated(env: &Env, project_id: u64) -> i128 {
    project::get_project_allocated(env, project_id)
}

pub fn get_config(env: &Env) -> ContractConfig {
    config::get_config(env)
}

pub fn get_project_count(env: &Env) -> u64 {
    project::get_project_count(env)
}
