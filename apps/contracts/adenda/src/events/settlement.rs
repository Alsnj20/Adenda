use soroban_sdk::{Address, BytesN, Env, Vec, contractevent};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FundsLocked {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub amendment_id: u64,
    pub from: Address,
    pub amount: i128,
    pub total_so_far: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BatchReleased {
    #[topic]
    pub project_id: u64,
    pub node_ids: Vec<u64>,
    pub total_amount: i128,
    pub fee_amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectCancelled {
    #[topic]
    pub project_id: u64,
    pub refundable: i128,
}

#[contractevent]
pub struct ProjectCompleted {
    #[topic]
    pub project_id: u64,
    pub completed_at: u64,
}

#[contractevent]
pub struct DepositClaimed {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub receipt: BytesN<32>,
    pub amendment_id: u64,
    pub amount: i128,
}

#[contractevent]
pub struct DepositRefunded {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub receipt: BytesN<32>,
    pub sender: Address,
    pub amount: i128,
}

pub fn funds_locked(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
    from: &Address,
    amount: i128,
    total_so_far: i128,
) {
    FundsLocked {
        project_id,
        amendment_id,
        from: from.clone(),
        amount,
        total_so_far,
    }
    .publish(env);
}

pub fn batch_released(
    env: &Env,
    project_id: u64,
    node_ids: Vec<u64>,
    total_amount: i128,
    fee_amount: i128,
) {
    BatchReleased {
        project_id,
        node_ids,
        total_amount,
        fee_amount,
    }
    .publish(env);
}

pub fn project_cancelled(env: &Env, project_id: u64, refundable: i128) {
    ProjectCancelled {
        project_id,
        refundable,
    }
    .publish(env);
}
