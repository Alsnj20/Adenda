extern crate std;

use soroban_sdk::{
    Address, Env, Vec,
    testutils::{Address as _, Ledger as _},
};

use crate::core::types::{NodeChange, NodeStatus};
use crate::error::AdendaError;
use crate::tests::setup::{self, INITIAL_FUNDER_BALANCE, balance, ids, push_usdc};

#[test]
fn genesis_push_claim_approve_release() {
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

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 7000);
    assert_eq!(
        ctx.client.claim_node_deposit(&pid, &1, &4000),
        NodeStatus::Funded
    );
    assert_eq!(
        ctx.client.claim_node_deposit(&pid, &2, &3000),
        NodeStatus::Funded
    );
    ctx.client.approve_node(&pid, &1, &ctx.funder);
    ctx.client.approve_node(&pid, &2, &ctx.funder);
    ctx.client.release_batch(&pid, &ids(&env, &[1, 2]));

    assert_eq!(balance(&env, &ctx.token, &a), 4000);
    assert_eq!(balance(&env, &ctx.token, &b), 3000);
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 0);
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE - 7000
    );

    let dash = ctx.client.get_dashboard(&pid);
    assert_eq!(dash.coverage_bps, 10_000);
    assert_eq!(dash.at_risk, 0);
    assert_eq!(dash.project_allocated, 0);
    assert_eq!(dash.vault_balance, 0);
    assert_eq!(dash.unallocated_vault, 0);
    for view in dash.nodes.iter() {
        assert_eq!(view.status, NodeStatus::Released);
    }
}

#[test]
fn claim_node_partial_then_full() {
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
    ctx.client
        .add_node(&pid, &a, &4000, &10, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 4000);
    assert_eq!(
        ctx.client.claim_node_deposit(&pid, &1, &1500),
        NodeStatus::Draft
    );
    let dash = ctx.client.get_dashboard(&pid);
    assert_eq!(dash.funded, 1500);
    assert_eq!(dash.project_allocated, 1500);
    assert_eq!(dash.vault_balance, 4000);
    assert_eq!(dash.unallocated_vault, 2500);

    assert_eq!(
        ctx.client.claim_node_deposit(&pid, &1, &2500),
        NodeStatus::Funded
    );
    let dash = ctx.client.get_dashboard(&pid);
    assert_eq!(dash.funded, 4000);
    assert_eq!(dash.project_allocated, 4000);
    assert_eq!(dash.unallocated_vault, 0);
}

#[test]
fn vault_underfunded_and_double_claim_prevented() {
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
        .add_node(&pid, &b, &4000, &20, &ids(&env, &[]), &None);

    let res = ctx.client.try_claim_node_deposit(&pid, &1, &1000);
    assert_eq!(res, Err(Ok(AdendaError::VaultUnderfunded)));

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 4000);
    assert_eq!(
        ctx.client.claim_node_deposit(&pid, &1, &4000),
        NodeStatus::Funded
    );

    let res = ctx.client.try_claim_node_deposit(&pid, &2, &1);
    assert_eq!(res, Err(Ok(AdendaError::VaultUnderfunded)));

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(2, Some(5000), None, None));
    let aid = ctx.client.create_amendment(&pid, &changes, &None);
    let res = ctx.client.try_claim_push_deposit(&pid, &aid, &1000);
    assert_eq!(res, Err(Ok(AdendaError::VaultUnderfunded)));
}

#[test]
fn claim_node_rejects_overfunding_without_residue_and_released() {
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
    ctx.client
        .add_node(&pid, &a, &4000, &10, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 5000);
    assert_eq!(
        ctx.client.claim_node_deposit(&pid, &1, &2500),
        NodeStatus::Draft
    );
    let res = ctx.client.try_claim_node_deposit(&pid, &1, &2000);
    assert_eq!(res, Err(Ok(AdendaError::Overfunding)));
    assert_eq!(
        ctx.client.claim_node_deposit(&pid, &1, &1500),
        NodeStatus::Funded
    );
    let res = ctx.client.try_claim_node_deposit(&pid, &1, &1);
    assert_eq!(res, Err(Ok(AdendaError::Overfunding)));

    ctx.client.approve_node(&pid, &1, &ctx.funder);
    ctx.client.release_batch(&pid, &ids(&env, &[1]));
    let res = ctx.client.try_claim_node_deposit(&pid, &1, &1);
    assert_eq!(res, Err(Ok(AdendaError::InvalidChange)));
}

#[test]
fn claim_push_deposit_rejects_overfunding_without_residue() {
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
    ctx.client
        .add_node(&pid, &a, &4000, &10, &ids(&env, &[]), &None);
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    let aid = ctx.client.create_amendment(&pid, &changes, &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 1500);
    assert!(!ctx.client.claim_push_deposit(&pid, &aid, &600));
    let res = ctx.client.try_claim_push_deposit(&pid, &aid, &500);
    assert_eq!(res, Err(Ok(AdendaError::Overfunding)));
    assert!(!ctx.client.claim_push_deposit(&pid, &aid, &400));
}

#[test]
fn approve_rejects_draft() {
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
    ctx.client
        .add_node(&pid, &a, &4000, &10, &ids(&env, &[]), &None);
    let res = ctx.client.try_approve_node(&pid, &1, &ctx.funder);
    assert_eq!(res, Err(Ok(AdendaError::NotApprovable)));
}

#[test]
fn rejects_past_deadline() {
    let env = Env::default();
    env.ledger().set_timestamp(1000);
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    let a = Address::generate(&env);

    let res = ctx
        .client
        .try_add_node(&pid, &a, &4000, &500, &ids(&env, &[]), &None);
    assert_eq!(res, Err(Ok(AdendaError::InvalidDeadline)));
    ctx.client
        .add_node(&pid, &a, &4000, &1500, &ids(&env, &[]), &None);

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, None, Some(500), None));
    let res = ctx.client.try_create_amendment(&pid, &changes, &None);
    assert_eq!(res, Err(Ok(AdendaError::InvalidDeadline)));
}

#[test]
fn rejects_payee_reassignment() {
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

    let mut changes = Vec::new(&env);
    changes.push_back(NodeChange {
        target: Some(1),
        payee: Some(b),
        amount: None,
        deadline: None,
        dependencies: None,
        meta_hash: None,
    });
    let res = ctx.client.try_create_amendment(&pid, &changes, &None);
    assert_eq!(res, Err(Ok(AdendaError::InvalidChange)));
}
