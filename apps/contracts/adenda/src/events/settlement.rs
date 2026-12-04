use soroban_sdk::{Address, BytesN, Env, Vec, contractevent};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AmendmentFunded {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub amendment_id: u64,
    pub from: Address,
    pub amount_usdc: i128,
    pub total_funded_usdc: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PaymentsReleased {
    #[topic]
    pub project_id: u64,
    pub deliverable_ids: Vec<u64>,
    pub total_amount_usdc: i128,
    pub fee_amount_usdc: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectCancelled {
    #[topic]
    pub project_id: u64,
    pub refundable_usdc: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectCompleted {
    #[topic]
    pub project_id: u64,
    pub completed_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BellDepositCredited {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub deposit_receipt_tx: BytesN<32>,
    pub amendment_id: u64,
    pub amount_usdc: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BellDepositRefunded {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub deposit_receipt_tx: BytesN<32>,
    pub sender_address: Address,
    pub amount_usdc: i128,
}

pub fn funds_locked(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
    from: &Address,
    amount_usdc: i128,
    total_funded_usdc: i128,
) {
    AmendmentFunded {
        project_id,
        amendment_id,
        from: from.clone(),
        amount_usdc,
        total_funded_usdc,
    }
    .publish(env);
}

pub fn batch_released(
    env: &Env,
    project_id: u64,
    deliverable_ids: Vec<u64>,
    total_amount_usdc: i128,
    fee_amount_usdc: i128,
) {
    PaymentsReleased {
        project_id,
        deliverable_ids,
        total_amount_usdc,
        fee_amount_usdc,
    }
    .publish(env);
}

pub fn project_cancelled(env: &Env, project_id: u64, refundable_usdc: i128) {
    ProjectCancelled {
        project_id,
        refundable_usdc,
    }
    .publish(env);
}

pub fn bell_deposit_credited(
    env: &Env,
    project_id: u64,
    deposit_receipt_tx: BytesN<32>,
    amendment_id: u64,
    amount_usdc: i128,
) {
    BellDepositCredited {
        project_id,
        deposit_receipt_tx,
        amendment_id,
        amount_usdc,
    }
    .publish(env);
}

pub fn bell_deposit_refunded(
    env: &Env,
    project_id: u64,
    deposit_receipt_tx: BytesN<32>,
    sender_address: Address,
    amount_usdc: i128,
) {
    BellDepositRefunded {
        project_id,
        deposit_receipt_tx,
        sender_address,
        amount_usdc,
    }
    .publish(env);
}
