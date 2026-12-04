use soroban_sdk::{Address, Env, Vec, contractevent};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AmendmentProposed {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub amendment_id: u64,
    pub required_funding: i128,
    pub signer_count: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AmendmentSigned {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub amendment_id: u64,
    #[topic]
    pub signer_address: Address,
    pub signature_count: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VersionActivated {
    #[topic]
    pub project_id: u64,
    pub amendment_id: u64,
    pub version: u64,
    pub budget: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AmendmentCancelled {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub amendment_id: u64,
    pub refunded: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ExcessRefunded {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub amendment_id: u64,
    pub to: Address,
    pub amount: i128,
}

pub fn created(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
    signers: &Vec<Address>,
    required_funding: i128,
) {
    AmendmentProposed {
        project_id,
        amendment_id,
        required_funding,
        signer_count: signers.len(),
    }
    .publish(env);
}

pub fn signed(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
    signer_address: &Address,
    signature_count: u32,
) {
    AmendmentSigned {
        project_id,
        amendment_id,
        signer_address: signer_address.clone(),
        signature_count,
    }
    .publish(env);
}

pub fn activated(env: &Env, project_id: u64, amendment_id: u64, version: u64, budget: i128) {
    VersionActivated {
        project_id,
        amendment_id,
        version,
        budget,
    }
    .publish(env);
}

pub fn cancelled(env: &Env, project_id: u64, amendment_id: u64, refunded: i128) {
    AmendmentCancelled {
        project_id,
        amendment_id,
        refunded,
    }
    .publish(env);
}

pub fn excess_refunded(env: &Env, project_id: u64, amendment_id: u64, to: &Address, amount: i128) {
    ExcessRefunded {
        project_id,
        amendment_id,
        to: to.clone(),
        amount,
    }
    .publish(env);
}
