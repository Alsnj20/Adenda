use soroban_sdk::{Env, Vec};

use crate::core::impact;
use crate::core::types::{
    Amendment, AmendmentImpact, ContractConfig, NodeChange, NodeStatus, NodeView, Project,
    ProjectDashboard, REVIEW_WINDOW_SECS,
};
use crate::error::AdendaError;
use crate::modules::amendment::validate_changes;
use crate::modules::vault_adapter;
use crate::storage::{amendment, node, project};

pub fn preview_impact(
    env: &Env,
    project_id: u64,
    changes: Vec<NodeChange>,
) -> Result<AmendmentImpact, AdendaError> {
    let proj = project::get(env, project_id)?;
    let nodes = node::load_all(env, project_id, proj.node_count)?;
    validate_changes(env, &nodes, &changes)?;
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
            status: n.status.clone(),
            blocked,
            delivered_at: n.delivered_at,
            review_deadline,
        });
    }
    let coverage_bps: u32 = if budget <= 0 {
        10_000
    } else {
        (funded * 10_000 / budget).min(10_000) as u32
    };
    let vault_balance = vault_adapter::balance(env, &proj.token);
    let unallocated_vault = vault_adapter::unallocated(env, &proj.token);
    Ok(ProjectDashboard {
        project_id,
        version: proj.version,
        budget,
        funded,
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

pub fn get_amendment(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
) -> Result<Amendment, AdendaError> {
    amendment::get(env, project_id, amendment_id)
}

pub fn get_config(env: &Env) -> ContractConfig {
    ContractConfig {
        platform_admin: project::get_platform_admin(env),
        usdc: project::get_usdc(env),
    }
}

pub fn get_project_count(env: &Env) -> u64 {
    project::get_project_count(env)
}
