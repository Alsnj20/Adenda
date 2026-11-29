use soroban_sdk::{Env, Vec};

use crate::core::impact;
use crate::core::types::{AmendmentImpact, NodeChange, NodeStatus, NodeView, ProjectDashboard};
use crate::error::AdendaError;
use crate::modules::amendment::validate_change;
use crate::storage::{node, project};

pub fn preview_impact(
    env: &Env,
    project_id: u64,
    changes: Vec<NodeChange>,
) -> Result<AmendmentImpact, AdendaError> {
    let proj = project::get(env, project_id)?;
    let nodes = node::load_all(env, project_id, proj.node_count)?;
    for change in changes.iter() {
        validate_change(env, &nodes, &change)?;
    }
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
        budget += n.amount;
        funded += n.funded_amount;
        let mut blocked = matches!(n.status, NodeStatus::Draft);
        for dependency in n.dependencies.iter() {
            match nodes.get(dependency) {
                Some(d) if matches!(d.status, NodeStatus::Approved | NodeStatus::Released) => {}
                _ => {
                    blocked = true;
                    break;
                }
            }
        }
        if blocked {
            at_risk += 1;
        }
        views.push_back(NodeView {
            id: n.id,
            payee: n.payee.clone(),
            amount: n.amount,
            funded_amount: n.funded_amount,
            deadline: n.deadline,
            status: n.status.clone(),
            blocked,
        });
    }
    let coverage_bps: u32 = if budget <= 0 {
        10_000
    } else {
        (funded * 10_000 / budget).min(10_000) as u32
    };
    Ok(ProjectDashboard {
        project_id,
        version: proj.version,
        budget,
        funded,
        coverage_bps,
        at_risk,
        nodes: views,
    })
}
