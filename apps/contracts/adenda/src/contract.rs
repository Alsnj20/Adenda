//! Contract interface: each endpoint forwards to `modules/*`, keeping
//! all logic in a single layer.

use soroban_sdk::{Address, Env, Vec, contract, contractimpl};

use crate::core::types::{AmendmentImpact, NodeChange, ProjectDashboard};
use crate::error::AdendaError;
use crate::modules::{amendment, project, settlement, views};

#[contract]
pub struct AdendaContract;

#[contractimpl]
impl AdendaContract {
    pub fn create_project(env: &Env, admin: Address, funder: Address) -> u64 {
        project::create_project(env, admin, funder)
    }

    pub fn add_node(
        env: &Env,
        project_id: u64,
        payee: Address,
        amount: i128,
        deadline: u64,
        dependencies: Vec<u64>,
    ) -> Result<u64, AdendaError> {
        project::add_node(env, project_id, payee, amount, deadline, dependencies)
    }

    pub fn approve_node(env: &Env, project_id: u64, node_id: u64) -> Result<(), AdendaError> {
        project::approve_node(env, project_id, node_id)
    }

    pub fn create_amendment(
        env: &Env,
        project_id: u64,
        changes: Vec<NodeChange>,
    ) -> Result<u64, AdendaError> {
        amendment::create_amendment(env, project_id, changes)
    }

    pub fn sign_amendment(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
        signer: Address,
    ) -> Result<bool, AdendaError> {
        amendment::sign_amendment(env, project_id, amendment_id, signer)
    }

    /// Records funding as internal accounting until the vault is defined.
    /// Transfers no tokens.
    pub fn fund_amendment(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
        from: Address,
        amount: i128,
    ) -> Result<bool, AdendaError> {
        amendment::fund_amendment(env, project_id, amendment_id, from, amount)
    }

    /// Status-only release: transitions funded Approved nodes to Released.
    /// Transfers no tokens.
    pub fn release_batch(
        env: &Env,
        project_id: u64,
        node_ids: Vec<u64>,
    ) -> Result<(), AdendaError> {
        settlement::release_batch(env, project_id, node_ids)
    }

    /// Status-only cancel: retains Released nodes, releases Approved nodes,
    /// and cancels the remainder. Returns the unexecuted funded amount.
    pub fn cancel_project(env: &Env, project_id: u64) -> Result<i128, AdendaError> {
        settlement::cancel_project(env, project_id)
    }

    pub fn preview_impact(
        env: &Env,
        project_id: u64,
        changes: Vec<NodeChange>,
    ) -> Result<AmendmentImpact, AdendaError> {
        views::preview_impact(env, project_id, changes)
    }

    pub fn get_dashboard(env: &Env, project_id: u64) -> Result<ProjectDashboard, AdendaError> {
        views::get_dashboard(env, project_id)
    }
}
