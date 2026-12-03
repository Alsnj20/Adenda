use soroban_sdk::{Address, BytesN, Env, contractevent};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectCreated {
    #[topic]
    pub project_id: u64,
    pub admin: Address,
    pub funder: Address,
    pub arbiter: Option<Address>,
    pub meta_hash: Option<BytesN<32>>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NodeAdded {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub node_id: u64,
    pub payee: Address,
    pub amount: i128,
    pub deadline: u64,
    pub meta_hash: Option<BytesN<32>>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NodeFunded {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub node_id: u64,
    pub amount: i128,
    pub total_so_far: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NodeApproved {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub node_id: u64,
    pub approver: Address,
}

pub fn created(
    env: &Env,
    project_id: u64,
    admin: &Address,
    funder: &Address,
    arbiter: &Option<Address>,
    meta_hash: &Option<BytesN<32>>,
) {
    ProjectCreated {
        project_id,
        admin: admin.clone(),
        funder: funder.clone(),
        arbiter: arbiter.clone(),
        meta_hash: meta_hash.clone(),
    }
    .publish(env);
}

pub fn node_added(
    env: &Env,
    project_id: u64,
    node_id: u64,
    payee: &Address,
    amount: i128,
    deadline: u64,
    meta_hash: &Option<BytesN<32>>,
) {
    NodeAdded {
        project_id,
        node_id,
        payee: payee.clone(),
        amount,
        deadline,
        meta_hash: meta_hash.clone(),
    }
    .publish(env);
}

pub fn node_funded(env: &Env, project_id: u64, node_id: u64, amount: i128, total_so_far: i128) {
    NodeFunded {
        project_id,
        node_id,
        amount,
        total_so_far,
    }
    .publish(env);
}

pub fn node_approved(env: &Env, project_id: u64, node_id: u64, approver: &Address) {
    NodeApproved {
        project_id,
        node_id,
        approver: approver.clone(),
    }
    .publish(env);
}
