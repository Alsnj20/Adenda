use soroban_sdk::{Address, BytesN, Env, contractevent};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DeliverySubmitted {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub deliverable_id: u64,
    pub delivered_at: u64,
    pub review_deadline: u64,
    pub evidence_hash: Option<BytesN<32>>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DeliveryFinalized {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub deliverable_id: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DisputeOpened {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub deliverable_id: u64,
    pub opened_by: Address,
    pub evidence_hash: Option<BytesN<32>>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DisputeResolved {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub deliverable_id: u64,
    pub approved: bool,
}

pub fn submitted(
    env: &Env,
    project_id: u64,
    deliverable_id: u64,
    delivered_at: u64,
    review_deadline: u64,
    evidence_hash: &Option<BytesN<32>>,
) {
    DeliverySubmitted {
        project_id,
        deliverable_id,
        delivered_at,
        review_deadline,
        evidence_hash: evidence_hash.clone(),
    }
    .publish(env);
}

pub fn finalized(env: &Env, project_id: u64, deliverable_id: u64) {
    DeliveryFinalized {
        project_id,
        deliverable_id,
    }
    .publish(env);
}

pub fn disputed(
    env: &Env,
    project_id: u64,
    deliverable_id: u64,
    opened_by: &Address,
    evidence_hash: &Option<BytesN<32>>,
) {
    DisputeOpened {
        project_id,
        deliverable_id,
        opened_by: opened_by.clone(),
        evidence_hash: evidence_hash.clone(),
    }
    .publish(env);
}

pub fn dispute_resolved(env: &Env, project_id: u64, deliverable_id: u64, approved: bool) {
    DisputeResolved {
        project_id,
        deliverable_id,
        approved,
    }
    .publish(env);
}
