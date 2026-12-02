extern crate std;

use soroban_sdk::{Address, Env, Vec, testutils::Address as _};

use crate::core::types::NodeStatus;
use crate::error::AdendaError;
use crate::tests::setup::{self, INITIAL_FUNDER_BALANCE, balance, ids, push_usdc};

#[test]
fn release_requires_approval_and_funding_and_transfers_sac() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    ctx.client
        .add_node(&pid, &a, &4000, &10, &ids(&env, &[]), &None);
    ctx.client
        .add_node(&pid, &b, &3000, &20, &ids(&env, &[1]), &None);

    let empty = ctx.client.try_release_batch(&pid, &ids(&env, &[]));
    assert_eq!(empty, Err(Ok(AdendaError::InvalidChange)));

    let res = ctx.client.try_release_batch(&pid, &ids(&env, &[1]));
    assert_eq!(res, Err(Ok(AdendaError::NotApprovable)));

    let mut changes = Vec::new(&env);
    changes.push_back(setup::create(&b, 2000, 30, ids(&env, &[])));
    let aid = ctx.client.create_amendment(&pid, &changes, &None);
    ctx.client.sign_amendment(&pid, &aid, &ctx.funder);
    ctx.client.sign_amendment(&pid, &aid, &b);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 2000);
    assert!(ctx.client.claim_push_deposit(&pid, &aid, &2000));
    ctx.client.approve_node(&pid, &3, &ctx.funder);

    let dup = ctx.client.try_release_batch(&pid, &ids(&env, &[3, 3]));
    assert_eq!(dup, Err(Ok(AdendaError::InvalidChange)));

    ctx.client.release_batch(&pid, &ids(&env, &[3]));

    assert_eq!(balance(&env, &ctx.token, &b), 2000);
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 0);
    let dash = ctx.client.get_dashboard(&pid);
    assert_eq!(dash.project_allocated, 0);
    assert_eq!(dash.vault_balance, 0);
    assert_eq!(dash.unallocated_vault, 0);
}

#[test]
fn cancel_liquidates_approved_and_refunds_rest_and_is_idempotent_error() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    ctx.client
        .add_node(&pid, &a, &4000, &10, &ids(&env, &[]), &None);
    ctx.client
        .add_node(&pid, &b, &3000, &20, &ids(&env, &[1]), &None);

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    changes.push_back(setup::update(2, Some(3500), None, None));
    changes.push_back(setup::create(&b, 2000, 30, ids(&env, &[])));
    let aid = ctx.client.create_amendment(&pid, &changes, &None);
    ctx.client.sign_amendment(&pid, &aid, &ctx.funder);
    ctx.client.sign_amendment(&pid, &aid, &a);
    ctx.client.sign_amendment(&pid, &aid, &b);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 3500);
    assert!(ctx.client.claim_push_deposit(&pid, &aid, &3500));

    ctx.client.approve_node(&pid, &3, &ctx.funder);
    let refundable = ctx.client.cancel_project(&pid, &false);
    assert_eq!(refundable, 1500);

    assert_eq!(balance(&env, &ctx.token, &b), 2000);
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE - 2000
    );
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 0);

    let dash = ctx.client.get_dashboard(&pid);
    assert_eq!(dash.nodes.len(), 3);
    assert_eq!(dash.budget, 2000);
    assert_eq!(dash.funded, 2000);
    assert_eq!(dash.project_allocated, 0);
    assert_eq!(dash.at_risk, 0);
    assert_eq!(dash.vault_balance, 0);
    assert_eq!(dash.unallocated_vault, 0);
    assert_eq!(dash.nodes.get(0).unwrap().status, NodeStatus::Cancelled);
    assert_eq!(dash.nodes.get(1).unwrap().status, NodeStatus::Cancelled);
    assert_eq!(dash.nodes.get(2).unwrap().status, NodeStatus::Released);

    let second = ctx.client.try_cancel_project(&pid, &false);
    assert_eq!(second, Err(Ok(AdendaError::InvalidChange)));
    assert!(ctx.client.get_project(&pid).cancelled);
}
