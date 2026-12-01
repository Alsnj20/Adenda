extern crate std;

use soroban_sdk::{
    Address, Env, Vec,
    testutils::Address as _,
    token::{Client as TokenClient, StellarAssetClient},
};

use crate::core::types::NodeChange;
use crate::{AdendaContract, AdendaContractClient};

pub const INITIAL_FUNDER_BALANCE: i128 = 1_000_000;

pub struct TestCtx<'a> {
    pub platform_admin: Address,
    pub admin: Address,
    pub funder: Address,
    pub token: Address,
    pub contract_id: Address,
    pub client: AdendaContractClient<'a>,
}

pub fn init<'a>(env: &'a Env) -> TestCtx<'a> {
    let platform_admin = Address::generate(env);
    let admin = Address::generate(env);
    let funder = Address::generate(env);
    let token_admin = Address::generate(env);
    env.mock_all_auths();

    let sac = env.register_stellar_asset_contract_v2(token_admin);
    let token = sac.address();
    StellarAssetClient::new(env, &token).mint(&funder, &INITIAL_FUNDER_BALANCE);

    let contract_id = env.register(AdendaContract, (&platform_admin, &token));
    let client = AdendaContractClient::new(env, &contract_id);
    TestCtx {
        platform_admin,
        admin,
        funder,
        token,
        contract_id,
        client,
    }
}

pub fn push_usdc(env: &Env, token: &Address, from: &Address, contract_id: &Address, amount: i128) {
    TokenClient::new(env, token).transfer(from, contract_id, &amount);
}

pub fn balance(env: &Env, token: &Address, addr: &Address) -> i128 {
    TokenClient::new(env, token).balance(addr)
}

pub fn ids(env: &Env, xs: &[u64]) -> Vec<u64> {
    let mut v = Vec::new(env);
    for x in xs {
        v.push_back(*x);
    }
    v
}

pub fn update(
    target: u64,
    amount: Option<i128>,
    deadline: Option<u64>,
    dependencies: Option<Vec<u64>>,
) -> NodeChange {
    NodeChange {
        target: Some(target),
        payee: None,
        amount,
        deadline,
        dependencies,
    }
}

pub fn create(
    payee: &Address,
    amount: i128,
    deadline: u64,
    dependencies: Vec<u64>,
) -> NodeChange {
    NodeChange {
        target: None,
        payee: Some(payee.clone()),
        amount: Some(amount),
        deadline: Some(deadline),
        dependencies: Some(dependencies),
    }
}
