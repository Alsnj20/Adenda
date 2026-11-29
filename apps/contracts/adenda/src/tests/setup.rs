extern crate std;

use soroban_sdk::{Address, Env, Vec, testutils::Address as _};

use crate::core::types::NodeChange;
use crate::{AdendaContract, AdendaContractClient};

pub fn init<'a>(env: &'a Env) -> (Address, Address, AdendaContractClient<'a>) {
    let admin = Address::generate(env);
    let funder = Address::generate(env);
    env.mock_all_auths();
    let contract_id = env.register(AdendaContract, ());
    let client = AdendaContractClient::new(env, &contract_id);
    (admin, funder, client)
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
