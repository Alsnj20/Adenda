//! Contract interface: each endpoint forwards to `modules/*`, keeping
//! all logic in a single layer.

use soroban_sdk::{Address, Env, Vec, contract, contractimpl};

use crate::core::types::{
    Amendment, AmendmentImpact, ContractConfig, NodeChange, NodeStatus, Project, ProjectDashboard,
};
use crate::error::AdendaError;
use crate::modules::{amendment, project, settlement, views};

#[contract]
pub struct AdendaContract;

#[contractimpl]
impl AdendaContract {
    pub fn __constructor(env: &Env, platform_admin: Address, usdc: Address) {
        project::init(env, platform_admin, usdc);
    }

    pub fn create_project(
        env: &Env,
        admin: Address,
        funder: Address,
        arbiter: Option<Address>,
    ) -> u64 {
        project::create_project(env, admin, funder, arbiter)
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

    pub fn claim_node_deposit(
        env: &Env,
        project_id: u64,
        node_id: u64,
        amount: i128,
    ) -> Result<NodeStatus, AdendaError> {
        project::claim_node_deposit(env, project_id, node_id, amount)
    }

    pub fn approve_node(
        env: &Env,
        project_id: u64,
        node_id: u64,
        approver: Address,
    ) -> Result<(), AdendaError> {
        project::approve_node(env, project_id, node_id, approver)
    }

    pub fn submit_delivery(
        env: &Env,
        project_id: u64,
        node_id: u64,
    ) -> Result<u64, AdendaError> {
        project::submit_delivery(env, project_id, node_id)
    }

    pub fn finalize_delivery(
        env: &Env,
        project_id: u64,
        node_id: u64,
    ) -> Result<(), AdendaError> {
        project::finalize_delivery(env, project_id, node_id)
    }

    pub fn dispute_node(
        env: &Env,
        project_id: u64,
        node_id: u64,
    ) -> Result<(), AdendaError> {
        project::dispute_node(env, project_id, node_id)
    }

    pub fn resolve_dispute(
        env: &Env,
        project_id: u64,
        node_id: u64,
        approve: bool,
    ) -> Result<NodeStatus, AdendaError> {
        project::resolve_dispute(env, project_id, node_id, approve)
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

    pub fn claim_push_deposit(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
        amount: i128,
    ) -> Result<bool, AdendaError> {
        amendment::claim_push_deposit(env, project_id, amendment_id, amount)
    }

    pub fn release_batch(
        env: &Env,
        project_id: u64,
        node_ids: Vec<u64>,
    ) -> Result<(), AdendaError> {
        settlement::release_batch(env, project_id, node_ids)
    }

    pub fn cancel_project(
        env: &Env,
        project_id: u64,
        by_arbiter: bool,
    ) -> Result<i128, AdendaError> {
        settlement::cancel_project(env, project_id, by_arbiter)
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

    pub fn get_project(env: &Env, project_id: u64) -> Result<Project, AdendaError> {
        views::get_project(env, project_id)
    }

    pub fn get_amendment(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
    ) -> Result<Amendment, AdendaError> {
        views::get_amendment(env, project_id, amendment_id)
    }

    pub fn get_config(env: &Env) -> ContractConfig {
        views::get_config(env)
    }

    pub fn get_project_count(env: &Env) -> u64 {
        views::get_project_count(env)
    }
}
