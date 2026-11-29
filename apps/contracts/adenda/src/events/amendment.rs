use soroban_sdk::{Address, Env, Vec, contractevent};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AmendmentCreated {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub amendment_id: u64,
    pub required_funding: i128,
    pub signer_count: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SignAdded {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub amendment_id: u64,
    #[topic]
    pub signer: Address,
    pub sig_count: u32,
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

pub fn created(
    env: &Env,
    project_id: u64,
    amendment_id: u64,
    signers: &Vec<Address>,
    required_funding: i128,
) {
    AmendmentCreated {
        project_id,
        amendment_id,
        required_funding,
        signer_count: signers.len(),
    }
    .publish(env);
}

pub fn signed(env: &Env, project_id: u64, amendment_id: u64, signer: &Address, sig_count: u32) {
    SignAdded {
        project_id,
        amendment_id,
        signer: signer.clone(),
        sig_count,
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
