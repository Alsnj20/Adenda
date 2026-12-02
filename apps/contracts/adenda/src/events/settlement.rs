use soroban_sdk::{Address, Env, contractevent};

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
    pub count: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectCancelled {
    #[topic]
    pub project_id: u64,
    pub refundable: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DeliverySubmitted {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub node_id: u64,
    pub delivered_at: u64,
    pub review_deadline: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NodeDisputed {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub node_id: u64,
    pub by: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DisputeResolved {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub node_id: u64,
    pub approved: bool,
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

pub fn batch_released(env: &Env, project_id: u64, count: u32) {
    BatchReleased { project_id, count }.publish(env);
}

pub fn project_cancelled(env: &Env, project_id: u64, refundable: i128) {
    ProjectCancelled {
        project_id,
        refundable,
    }
    .publish(env);
}

pub fn delivery_submitted(
    env: &Env,
    project_id: u64,
    node_id: u64,
    delivered_at: u64,
    review_deadline: u64,
) {
    DeliverySubmitted {
        project_id,
        node_id,
        delivered_at,
        review_deadline,
    }
    .publish(env);
}

pub fn node_disputed(env: &Env, project_id: u64, node_id: u64, by: &Address) {
    NodeDisputed {
        project_id,
        node_id,
        by: by.clone(),
    }
    .publish(env);
}

pub fn dispute_resolved(env: &Env, project_id: u64, node_id: u64, approved: bool) {
    DisputeResolved {
        project_id,
        node_id,
        approved,
    }
    .publish(env);
}
