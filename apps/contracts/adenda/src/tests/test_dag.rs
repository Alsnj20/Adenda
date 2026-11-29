extern crate std;

use soroban_sdk::{Address, Env, Vec, testutils::Address as _};

use crate::error::AdendaError;
use crate::tests::setup::{self, ids};

#[test]
fn rejects_missing_dependency() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let payee = Address::generate(&env);
    let res = client.try_add_node(&pid, &payee, &1000, &10, &ids(&env, &[9]));
    assert_eq!(res, Err(Ok(AdendaError::DependencyNotFound)));
}

#[test]
fn rejects_cycle_introduced_by_amendment() {
    // 1 <- 2 <- 3, then the amendment makes 1 depend on 3.
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    let c = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));
    client.add_node(&pid, &c, &3000, &30, &ids(&env, &[2]));
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, None, None, Some(ids(&env, &[3]))));
    let res = client.try_create_amendment(&pid, &changes);
    assert_eq!(res, Err(Ok(AdendaError::CycleDetected)));
}

#[test]
fn approve_blocked_until_dependencies_approved() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));
    let res = client.try_approve_node(&pid, &2);
    assert_eq!(res, Err(Ok(AdendaError::DependencyNotApproved)));
    client.approve_node(&pid, &1);
    client.approve_node(&pid, &2);
}
