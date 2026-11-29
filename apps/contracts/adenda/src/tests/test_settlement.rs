extern crate std;

use soroban_sdk::{Address, Env, Vec, testutils::Address as _};

use crate::error::AdendaError;
use crate::tests::setup::{self, ids};

#[test]
fn release_requires_approval_and_funding() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));

    // Draft nodes cannot be released.
    let res = client.try_release_batch(&pid, &ids(&env, &[1]));
    assert_eq!(res, Err(Ok(AdendaError::NotApprovable)));

    // A node created through a funded amendment is Funded; approve then release.
    let mut changes = Vec::new(&env);
    changes.push_back(setup::create(&b, 2000, 30, ids(&env, &[])));
    let aid = client.create_amendment(&pid, &changes);
    client.sign_amendment(&pid, &aid, &funder);
    client.sign_amendment(&pid, &aid, &b);
    assert_eq!(client.fund_amendment(&pid, &aid, &funder, &2000), true);
    client.approve_node(&pid, &3);
    client.release_batch(&pid, &ids(&env, &[3]));
}

#[test]
fn cancel_liquidates_approved_and_refunds_rest() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));

    // n1 +1000 (funded 1000/5000), n2 +500 (funded 500/3500), n3 created funded.
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    changes.push_back(setup::update(2, Some(3500), None, None));
    changes.push_back(setup::create(&b, 2000, 30, ids(&env, &[])));
    let aid = client.create_amendment(&pid, &changes);
    client.sign_amendment(&pid, &aid, &funder);
    client.sign_amendment(&pid, &aid, &a);
    client.sign_amendment(&pid, &aid, &b);
    assert_eq!(client.fund_amendment(&pid, &aid, &funder, &3500), true);

    client.approve_node(&pid, &3);
    let refundable = client.cancel_project(&pid);
    assert_eq!(refundable, 1500);

    let dash = client.get_dashboard(&pid);
    assert_eq!(dash.nodes.len(), 3);
}
