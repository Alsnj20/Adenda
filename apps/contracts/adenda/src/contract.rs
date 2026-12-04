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
        bell_operator: Address,
        usdc_token: Address,
        fee_treasury: Address,
        fee_bps: u32,
    ) {
        project::init(env, bell_operator, usdc_token, fee_treasury, fee_bps);
    }

    pub fn create_project(
        env: &Env,
        project_manager: Address,
        client_funder: Address,
        dispute_arbiter: Option<Address>,
        payout_mode: PayoutMode,
        metadata_hash: Option<BytesN<32>>,
    ) -> Result<u64, AdendaError> {
        project::create_project(
            env,
            project_manager,
            client_funder,
            dispute_arbiter,
            payout_mode,
            metadata_hash,
        )
    }

    pub fn add_project_deliverable(
        env: &Env,
        project_id: u64,
        provider_payee: Address,
        amount_usdc: i128,
        deadline_ts: u64,
        dependency_ids: Vec<u64>,
        metadata_hash: Option<BytesN<32>>,
    ) -> Result<u64, AdendaError> {
        project::add_node(
            env,
            project_id,
            provider_payee,
            amount_usdc,
            deadline_ts,
            dependency_ids,
            metadata_hash,
        )
    }

    pub fn credit_bell_deposit_receipt(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
        deposit_receipt_tx: BytesN<32>,
        amount_usdc: i128,
        deliverable_allocations: Vec<(u64, i128)>,
    ) -> Result<bool, AdendaError> {
        settlement::credit_bell_deposit_receipt(
            env,
            project_id,
            amendment_id,
            deposit_receipt_tx,
            amount_usdc,
            deliverable_allocations,
        )
    }

    pub fn refund_bell_deposit_receipt(
        env: &Env,
        project_id: u64,
        deposit_receipt_tx: BytesN<32>,
        sender_address: Address,
        amount_usdc: i128,
    ) -> Result<(), AdendaError> {
        settlement::refund_bell_deposit_receipt(
            env,
            project_id,
            deposit_receipt_tx,
            sender_address,
            amount_usdc,
        )
    }

    pub fn propose_scope_amendment(
        env: &Env,
        project_id: u64,
        deliverable_changes: Vec<NodeChange>,
        metadata_hash: Option<BytesN<32>>,
    ) -> Result<u64, AdendaError> {
        amendment::create_amendment(env, project_id, deliverable_changes, metadata_hash)
    }

    pub fn sign_scope_amendment(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
        signer_address: Address,
    ) -> Result<bool, AdendaError> {
        amendment::sign_amendment(env, project_id, amendment_id, signer_address)
    }

    pub fn cancel_scope_amendment(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
        caller_address: Address,
    ) -> Result<i128, AdendaError> {
        amendment::cancel_amendment(env, project_id, amendment_id, caller_address)
    }

    pub fn submit_deliverable_work(
        env: &Env,
        project_id: u64,
        deliverable_id: u64,
        evidence_hash: Option<BytesN<32>>,
    ) -> Result<u64, AdendaError> {
        delivery::submit_delivery(env, project_id, deliverable_id, evidence_hash)
    }

    pub fn approve_deliverable_work(
        env: &Env,
        project_id: u64,
        deliverable_id: u64,
        approver_address: Address,
    ) -> Result<(), AdendaError> {
        project::approve_node(env, project_id, deliverable_id, approver_address)
    }

    pub fn finalize_deliverable_review(
        env: &Env,
        project_id: u64,
        deliverable_id: u64,
    ) -> Result<(), AdendaError> {
        delivery::finalize_delivery(env, project_id, deliverable_id)
    }

    pub fn open_deliverable_dispute(
        env: &Env,
        project_id: u64,
        deliverable_id: u64,
        evidence_hash: Option<BytesN<32>>,
    ) -> Result<(), AdendaError> {
        delivery::dispute_node(env, project_id, deliverable_id, evidence_hash)
    }

    pub fn resolve_deliverable_dispute(
        env: &Env,
        project_id: u64,
        deliverable_id: u64,
        approve_work: bool,
    ) -> Result<NodeStatus, AdendaError> {
        delivery::resolve_dispute(env, project_id, deliverable_id, approve_work)
    }

    pub fn release_approved_payments(
        env: &Env,
        project_id: u64,
        deliverable_ids: Vec<u64>,
    ) -> Result<(), AdendaError> {
        settlement::release_batch(env, project_id, deliverable_ids)
    }

    pub fn complete_project(env: &Env, project_id: u64) -> Result<(), AdendaError> {
        settlement::complete_project(env, project_id)
    }

    pub fn cancel_project_and_settle(
        env: &Env,
        project_id: u64,
        cancelled_by_arbiter: bool,
    ) -> Result<i128, AdendaError> {
        settlement::cancel_project(env, project_id, cancelled_by_arbiter)
    }

    pub fn get_contract_config(env: &Env) -> ContractConfig {
        views::get_config(env)
    }

    pub fn get_project_count(env: &Env) -> u64 {
        views::get_project_count(env)
    }

    pub fn get_project_details(env: &Env, project_id: u64) -> Result<Project, AdendaError> {
        views::get_project(env, project_id)
    }

    pub fn get_project_dashboard(
        env: &Env,
        project_id: u64,
    ) -> Result<ProjectDashboard, AdendaError> {
        views::get_dashboard(env, project_id)
    }

    pub fn get_deliverable_details(
        env: &Env,
        project_id: u64,
        deliverable_id: u64,
    ) -> Result<Node, AdendaError> {
        views::get_node(env, project_id, deliverable_id)
    }

    pub fn get_amendment_details(
        env: &Env,
        project_id: u64,
        amendment_id: u64,
    ) -> Result<Amendment, AdendaError> {
        views::get_amendment(env, project_id, amendment_id)
    }

    pub fn get_project_version(
        env: &Env,
        project_id: u64,
        version: u64,
    ) -> Result<ProjectVersion, AdendaError> {
        views::get_version(env, project_id, version)
    }

    pub fn preview_amendment_impact(
        env: &Env,
        project_id: u64,
        deliverable_changes: Vec<NodeChange>,
    ) -> Result<AmendmentImpact, AdendaError> {
        views::preview_impact(env, project_id, deliverable_changes)
    }

    pub fn get_project_allocated_balance(env: &Env, project_id: u64) -> i128 {
        views::get_project_allocated(env, project_id)
    }
}
