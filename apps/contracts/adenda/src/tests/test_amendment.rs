extern crate std;

use soroban_sdk::{Address, Env, Vec, testutils::Address as _};

use crate::error::AdendaError;
use crate::tests::setup::{self, ids};

fn v2_changes(env: &Env) -> Vec<crate::core::types::NodeChange> {
    let mut changes = Vec::new(env);
    changes.push_back(setup::update(1, Some(5000), Some(24), None));
    changes.push_back(setup::update(2, Some(3600), Some(34), None));
    changes.push_back(setup::update(3, Some(3400), Some(44), None));
    changes
}

#[test]
fn stays_on_v1_until_last_signature() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    let c = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));
    client.add_node(&pid, &c, &3000, &30, &ids(&env, &[2]));
    let aid = client.create_amendment(&pid, &v2_changes(&env));

    assert_eq!(client.fund_amendment(&pid, &aid, &funder, &2000), false);
    assert_eq!(client.sign_amendment(&pid, &aid, &funder), false);
    assert_eq!(client.sign_amendment(&pid, &aid, &a), false);
    assert_eq!(client.sign_amendment(&pid, &aid, &b), false);

    let dash = client.get_dashboard(&pid);
    assert_eq!(dash.version, 1);
    assert_eq!(dash.budget, 10_000);

    assert_eq!(client.sign_amendment(&pid, &aid, &c), true);
    let dash = client.get_dashboard(&pid);
    assert_eq!(dash.version, 2);
    assert_eq!(dash.budget, 12_000);
    // Only the +2000 delta is funded; the v1 base has no vault yet.
    assert_eq!(dash.coverage_bps, 1666);
}

#[test]
fn stays_on_v1_until_fully_funded() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    let c = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));
    client.add_node(&pid, &c, &3000, &30, &ids(&env, &[2]));
    let aid = client.create_amendment(&pid, &v2_changes(&env));

    client.sign_amendment(&pid, &aid, &funder);
    client.sign_amendment(&pid, &aid, &a);
    client.sign_amendment(&pid, &aid, &b);
    client.sign_amendment(&pid, &aid, &c);
    assert_eq!(client.fund_amendment(&pid, &aid, &funder, &1500), false);

    let dash = client.get_dashboard(&pid);
    assert_eq!(dash.version, 1);
    assert_eq!(dash.budget, 10_000);

    assert_eq!(client.fund_amendment(&pid, &aid, &funder, &500), true);
    let dash = client.get_dashboard(&pid);
    assert_eq!(dash.version, 2);
    assert_eq!(dash.budget, 12_000);
}

#[test]
fn unaffected_payee_is_not_a_signer() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    let solo = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    client.add_node(&pid, &solo, &1500, &10, &ids(&env, &[]));
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    let aid = client.create_amendment(&pid, &changes);
    let res = client.try_sign_amendment(&pid, &aid, &solo);
    assert_eq!(res, Err(Ok(AdendaError::NotRequiredSigner)));
}

#[test]
fn double_sign_and_late_fund_rejected() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    let aid = client.create_amendment(&pid, &changes);
    client.sign_amendment(&pid, &aid, &funder);
    let res = client.try_sign_amendment(&pid, &aid, &funder);
    assert_eq!(res, Err(Ok(AdendaError::AlreadySigned)));
    client.sign_amendment(&pid, &aid, &a);
    assert_eq!(client.fund_amendment(&pid, &aid, &funder, &1000), true);
    let res = client.try_fund_amendment(&pid, &aid, &funder, &1);
    assert_eq!(res, Err(Ok(AdendaError::AlreadyExecuted)));
}

#[test]
fn preview_matches_execution_math() {
    let env = Env::default();
    let (admin, funder, client) = setup::init(&env);
    let pid = client.create_project(&admin, &funder);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    let c = Address::generate(&env);
    client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));
    client.add_node(&pid, &c, &3000, &30, &ids(&env, &[2]));
    let rep = client.preview_impact(&pid, &v2_changes(&env));
    assert_eq!(rep.budget_before, 10_000);
    assert_eq!(rep.budget_after, 12_000);
    assert_eq!(rep.delta, 2_000);
    assert_eq!(rep.required_funding, 2_000);
    assert_eq!(rep.max_deadline_before, 30);
    assert_eq!(rep.max_deadline_after, 44);
    assert_eq!(rep.affected.len(), 3);
}
