use soroban_sdk::{Address, BytesN, Env, Vec, contract, contractimpl};

use crate::core::types::{
    Amendment, ContractConfig, Node, NodeChange, NodeStatus, PayoutMode, Project, ProjectVersion,
};
use crate::core::views::{AmendmentImpact, ProjectDashboard};
use crate::error::AdendaError;
use crate::modules::{amendment, delivery, project, settlement, views};

#[contract]
pub struct AdendaContract;

#[contractimpl]
impl AdendaContract {
    pub fn __constructor(
        env: &Env,
        platform_admin: Address,
        usdc: Address,
        treasury: Address,
        fee_bps: u32,
    ) {
        project::init(env, platform_admin, usdc, treasury, fee_bps);
    }

    pub fn create_project(
        env: &Env,
        admin: Address,
        funder: Address,
        arbiter: Option<Address>,
        payout_mode: PayoutMode,
        meta_hash: Option<BytesN<32>>,
    ) -> Result<u64, AdendaError> {
        project::create_project(env, admin, funder, arbiter, payout_mode, meta_hash)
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
        project::add_node(
            env,
            project_id,
            payee,
            amount,
            deadline,
            dependencies,
            meta_hash,
        )
    }

    #[cfg(test)]
    pub fn claim_node_deposit(
        env: &Env,
        project_id: u64,
        node_id: u64,
        amount: i128,
    ) -> Result<NodeStatus, AdendaError> {
        crate::storage::config::get_platform_admin(env).require_auth();
        project::claim_node_deposit(env, project_id, node_id, amount)
    }

    pub fn claim_node_deposit_receipt(
        env: &Env,
        project_id: u64,
        receipt: BytesN<32>,
        amount: i128,
        allocations: Vec<(u64, i128)>,
    ) -> Result<(), AdendaError> {
        settlement::claim_node_deposit_receipt(env, project_id, receipt, amount, allocations)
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
        evidence_hash: Option<BytesN<32>>,
    ) -> Result<u64, AdendaError> {
        delivery::submit_delivery(env, project_id, node_id, evidence_hash)
    }

    pub fn finalize_delivery(env: &Env, project_id: u64, node_id: u64) -> Result<(), AdendaError> {
        delivery::finalize_delivery(env, project_id, node_id)
    }

    pub fn dispute_node(
        env: &Env,
        project_id: u64,
        node_id: u64,
        evidence_hash: Option<BytesN<32>>,
    ) -> Result<(), AdendaError> {
        delivery::dispute_node(env, project_id, node_id, evidence_hash)
    }

    pub fn resolve_dispute(
        env: &Env,
        project_id: u64,
        node_id: u64,
        approve: bool,
    ) -> Result<NodeStatus, AdendaError> {
        delivery::resolve_dispute(env, project_id, node_id, approve)
    }

    pub fn create_amendment(
        env: &Env,
        project_id: u64,
        changes: Vec<NodeChange>,
        meta_hash: Option<BytesN<32>>,
    ) -> Result<u64, AdendaError> {
        amendment::create_amendment(env, project_id, changes, meta_hash)
    }

    pub fn sign_amendment(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
        signer: Address,
    ) -> Result<bool, AdendaError> {
        amendment::sign_amendment(env, project_id, amendment_id, signer)
    }

    #[cfg(test)]
    pub fn claim_push_deposit(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
        amount: i128,
    ) -> Result<bool, AdendaError> {
        crate::storage::config::get_platform_admin(env).require_auth();
        amendment::claim_push_deposit(env, project_id, amendment_id, amount)
    }

    pub fn claim_amendment_deposit_receipt(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
        receipt: BytesN<32>,
        amount: i128,
    ) -> Result<bool, AdendaError> {
        settlement::claim_amendment_deposit_receipt(env, project_id, amendment_id, receipt, amount)
    }

    pub fn refund_deposit_receipt(
        env: &Env,
        project_id: u64,
        receipt: BytesN<32>,
        sender: Address,
        amount: i128,
    ) -> Result<(), AdendaError> {
        settlement::refund_deposit_receipt(env, project_id, receipt, sender, amount)
    }

    pub fn complete_project(env: &Env, project_id: u64) -> Result<(), AdendaError> {
        settlement::complete_project(env, project_id)
    }

    pub fn cancel_amendment(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
        caller: Address,
    ) -> Result<i128, AdendaError> {
        amendment::cancel_amendment(env, project_id, amendment_id, caller)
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

    pub fn get_node(env: &Env, project_id: u64, node_id: u64) -> Result<Node, AdendaError> {
        views::get_node(env, project_id, node_id)
    }

    pub fn get_version(
        env: &Env,
        project_id: u64,
        version: u64,
    ) -> Result<ProjectVersion, AdendaError> {
        views::get_version(env, project_id, version)
    }

    pub fn get_amendment(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
    ) -> Result<Amendment, AdendaError> {
        views::get_amendment(env, project_id, amendment_id)
    }

    pub fn get_project_allocated(env: &Env, project_id: u64) -> i128 {
        views::get_project_allocated(env, project_id)
    }

    pub fn get_config(env: &Env) -> ContractConfig {
        views::get_config(env)
    }

    pub fn get_project_count(env: &Env) -> u64 {
        views::get_project_count(env)
    }
}
