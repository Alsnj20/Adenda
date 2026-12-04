use soroban_sdk::{Address, BytesN, Env, contractevent};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectCreated {
    #[topic]
    pub project_id: u64,
    pub project_manager: Address,
    pub client_funder: Address,
    pub dispute_arbiter: Option<Address>,
    pub metadata_hash: Option<BytesN<32>>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DeliverableAdded {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub deliverable_id: u64,
    pub provider_payee: Address,
    pub amount_usdc: i128,
    pub deadline_ts: u64,
    pub metadata_hash: Option<BytesN<32>>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DeliverableFunded {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub deliverable_id: u64,
    pub amount_usdc: i128,
    pub total_funded_usdc: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DeliverableApproved {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub deliverable_id: u64,
    pub approver_address: Address,
}

pub fn created(
    env: &Env,
    project_id: u64,
    project_manager: &Address,
    client_funder: &Address,
    dispute_arbiter: &Option<Address>,
    metadata_hash: &Option<BytesN<32>>,
) {
    ProjectCreated {
        project_id,
        project_manager: project_manager.clone(),
        client_funder: client_funder.clone(),
        dispute_arbiter: dispute_arbiter.clone(),
        metadata_hash: metadata_hash.clone(),
    }
    .publish(env);
}

pub fn node_added(
    env: &Env,
    project_id: u64,
    deliverable_id: u64,
    provider_payee: &Address,
    amount_usdc: i128,
    deadline_ts: u64,
    metadata_hash: &Option<BytesN<32>>,
) {
    DeliverableAdded {
        project_id,
        deliverable_id,
        provider_payee: provider_payee.clone(),
        amount_usdc,
        deadline_ts,
        metadata_hash: metadata_hash.clone(),
    }
    .publish(env);
}

pub fn node_funded(
    env: &Env,
    project_id: u64,
    deliverable_id: u64,
    amount_usdc: i128,
    total_funded_usdc: i128,
) {
    DeliverableFunded {
        project_id,
        deliverable_id,
        amount_usdc,
        total_funded_usdc,
    }
    .publish(env);
}

pub fn node_approved(env: &Env, project_id: u64, deliverable_id: u64, approver_address: &Address) {
    DeliverableApproved {
        project_id,
        deliverable_id,
        approver_address: approver_address.clone(),
    }
    .publish(env);
}
