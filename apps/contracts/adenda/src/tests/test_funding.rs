extern crate std;

use soroban_sdk::{
    Address, Env, Vec,
    testutils::{Address as _, Ledger as _},
};

use crate::core::types::{NodeChange, NodeStatus};
use crate::error::AdendaError;
use crate::tests::setup::{self, ids};

#[test]
fn genesis_fund_approve_release() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));

    assert_eq!(client.fund_node(&pid, &1, &funder, &4000), NodeStatus::Funded);
    assert_eq!(client.fund_node(&pid, &2, &funder, &3000), NodeStatus::Funded);
    client.approve_node(&pid, &1);
    client.approve_node(&pid, &2);
    client.release_batch(&pid, &ids(&env, &[1, 2]));

    let dash = client.get_dashboard(&pid);
    assert_eq!(dash.coverage_bps, 10_000);
    assert_eq!(dash.at_risk, 0);
    for view in dash.nodes.iter() {
        assert_eq!(view.status, NodeStatus::Released);
    }
}

#[test]
fn fund_node_partial_then_full() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));

    assert_eq!(client.fund_node(&pid, &1, &funder, &1500), NodeStatus::Draft);
    assert_eq!(client.fund_node(&pid, &1, &funder, &2500), NodeStatus::Funded);
    let dash = client.get_dashboard(&pid);
    assert_eq!(dash.funded, 4000);
}

#[test]
fn fund_node_rejects_overfunding_stranger_and_released() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    let stranger = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));

    let res = client.try_fund_node(&pid, &1, &stranger, &1000);
    assert_eq!(res, Err(Ok(AdendaError::Unauthorized)));

    client.fund_node(&pid, &1, &funder, &4000);
    let res = client.try_fund_node(&pid, &1, &funder, &1);
    assert_eq!(res, Err(Ok(AdendaError::Overfunding)));

    client.approve_node(&pid, &1);
    client.release_batch(&pid, &ids(&env, &[1]));
    let res = client.try_fund_node(&pid, &1, &funder, &1);
    assert_eq!(res, Err(Ok(AdendaError::InvalidChange)));
}

#[test]
fn fund_amendment_rejects_overfunding_without_residue() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    let aid = client.create_amendment(&pid, &changes);

    assert_eq!(client.fund_amendment(&pid, &aid, &funder, &600), false);
    let res = client.try_fund_amendment(&pid, &aid, &funder, &500);
    assert_eq!(res, Err(Ok(AdendaError::Overfunding)));
    // Exact remainder still accepted: the rejected 500 left no residue.
    assert_eq!(client.fund_amendment(&pid, &aid, &funder, &400), false);
}

#[test]
fn approve_rejects_draft() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    let res = client.try_approve_node(&pid, &1);
    assert_eq!(res, Err(Ok(AdendaError::NotApprovable)));
}

#[test]
fn rejects_past_deadline() {
    let env = Env::default();
    env.ledger().set_timestamp(1000);
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);

    let res = client.try_add_node(&pid, &a, &4000, &500, &ids(&env, &[]));
    assert_eq!(res, Err(Ok(AdendaError::InvalidDeadline)));
    client.add_node(&pid, &a, &4000, &1500, &ids(&env, &[]));

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, None, Some(500), None));
    let res = client.try_create_amendment(&pid, &changes);
    assert_eq!(res, Err(Ok(AdendaError::InvalidDeadline)));
}

#[test]
fn rejects_payee_reassignment() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));

    let mut changes = Vec::new(&env);
    changes.push_back(NodeChange {
        target: Some(1),
        payee: Some(b),
        amount: None,
        deadline: None,
        dependencies: None,
    });
    let res = client.try_create_amendment(&pid, &changes);
    assert_eq!(res, Err(Ok(AdendaError::InvalidChange)));
}
