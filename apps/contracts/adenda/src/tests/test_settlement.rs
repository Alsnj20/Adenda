extern crate std;

use soroban_sdk::{Address, Env, Vec, testutils::Address as _};

use crate::core::types::NodeStatus;
use crate::error::AdendaError;
use crate::tests::setup::{
    self, INITIAL_FUNDER_BALANCE, alloc, balance, ids, no_alloc, push_usdc, receipt,
};

#[test]
fn verified_genesis_receipt_is_atomic_and_closeout_freezes_a_settled_project() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    let payee = Address::generate(&env);
    let tx_receipt = receipt(&env, 7);
    let invalid = Vec::from_array(&env, [(1u64, 2_000i128), (2, 500)]);
    let allocations = Vec::from_array(&env, [(1u64, 2_000i128), (2, 1_000)]);
    assert_eq!(
        ctx.client.try_complete_project(&pid),
        Err(Ok(AdendaError::InvalidChange))
    );
    ctx.client
        .add_project_deliverable(&pid, &payee, &2_000, &10, &ids(&env, &[]), &None);
    ctx.client
        .add_project_deliverable(&pid, &payee, &1_000, &20, &ids(&env, &[1]), &None);
    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 3_000);
    assert_eq!(
        ctx.client
            .try_credit_bell_deposit_receipt(&pid, &0, &tx_receipt, &3_000, &invalid),
        Err(Ok(AdendaError::InvalidAmount)),
    );
    let overfunded = Vec::from_array(&env, [(1u64, 1_500i128), (2, 1_500)]);
    assert_eq!(
        ctx.client
            .try_credit_bell_deposit_receipt(&pid, &0, &tx_receipt, &3_000, &overfunded),
        Err(Ok(AdendaError::Overfunding)),
    );
    assert_eq!(ctx.client.get_project_allocated_balance(&pid), 0);

    assert!(
        !ctx.client
            .credit_bell_deposit_receipt(&pid, &0, &tx_receipt, &3_000, &allocations,)
    );
    assert!(
        env.auths()
            .iter()
            .all(|(address, _)| address == &ctx.platform_admin)
    );
    assert_eq!(
        ctx.client
            .try_credit_bell_deposit_receipt(&pid, &0, &tx_receipt, &3_000, &allocations),
        Err(Ok(AdendaError::AlreadyExecuted)),
    );
    assert_eq!(
        ctx.client.try_complete_project(&pid),
        Err(Ok(AdendaError::InvalidChange))
    );
    ctx.client.approve_deliverable_work(&pid, &1, &ctx.funder);
    ctx.client.approve_deliverable_work(&pid, &2, &ctx.funder);
    ctx.client
        .release_approved_payments(&pid, &ids(&env, &[1, 2]));
    env.set_auths(&[]);
    ctx.client.complete_project(&pid);
    assert!(env.auths().is_empty());
    env.mock_all_auths();
    assert!(ctx.client.get_project_details(&pid).completed);
    assert_eq!(
        ctx.client.try_cancel_project_and_settle(&pid, &false),
        Err(Ok(AdendaError::InvalidChange))
    );
    assert_eq!(
        ctx.client
            .try_add_project_deliverable(&pid, &payee, &1_000, &30, &ids(&env, &[]), &None),
        Err(Ok(AdendaError::InvalidChange)),
    );
}

#[test]
fn late_receipt_refund_uses_only_unallocated_tokens_and_cannot_repeat() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    let refund_tx = receipt(&env, 8);
    ctx.client
        .add_project_deliverable(&pid, &ctx.admin, &1_000, &10, &ids(&env, &[]), &None);
    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 1_000);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &1_000,
        &alloc(&env, 1, 1_000),
    );
    assert_eq!(
        ctx.client
            .try_refund_bell_deposit_receipt(&pid, &refund_tx, &ctx.funder, &1_000),
        Err(Ok(AdendaError::VaultUnderfunded)),
    );
    ctx.client.approve_deliverable_work(&pid, &1, &ctx.funder);
    ctx.client.release_approved_payments(&pid, &ids(&env, &[1]));
    ctx.client.complete_project(&pid);
    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 2_000);
    ctx.client
        .refund_bell_deposit_receipt(&pid, &refund_tx, &ctx.funder, &1_000);
    assert_eq!(
        ctx.client
            .try_refund_bell_deposit_receipt(&pid, &refund_tx, &ctx.funder, &1_000),
        Err(Ok(AdendaError::AlreadyExecuted)),
    );
    assert!(ctx.client.get_project_details(&pid).completed);
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 1_000);
}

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
        .add_project_deliverable(&pid, &a, &4000, &10, &ids(&env, &[]), &None);
    ctx.client
        .add_project_deliverable(&pid, &b, &3000, &20, &ids(&env, &[1]), &None);

    let empty = ctx
        .client
        .try_release_approved_payments(&pid, &ids(&env, &[]));
    assert_eq!(empty, Err(Ok(AdendaError::InvalidChange)));

    let res = ctx
        .client
        .try_release_approved_payments(&pid, &ids(&env, &[1]));
    assert_eq!(res, Err(Ok(AdendaError::NotApprovable)));

    let mut changes = Vec::new(&env);
    changes.push_back(setup::create(&b, 2000, 30, ids(&env, &[])));
    let aid = ctx.client.propose_scope_amendment(&pid, &changes, &None);
    ctx.client.sign_scope_amendment(&pid, &aid, &ctx.funder);
    ctx.client.sign_scope_amendment(&pid, &aid, &b);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 2000);
    assert!(ctx.client.credit_bell_deposit_receipt(
        &pid,
        &aid,
        &receipt(&env, 1),
        &2000,
        &no_alloc(&env),
    ));
    ctx.client.approve_deliverable_work(&pid, &3, &ctx.funder);

    let dup = ctx
        .client
        .try_release_approved_payments(&pid, &ids(&env, &[3, 3]));
    assert_eq!(dup, Err(Ok(AdendaError::InvalidChange)));

    ctx.client.release_approved_payments(&pid, &ids(&env, &[3]));

    assert_eq!(balance(&env, &ctx.token, &b), 2000);
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 0);
    let dash = ctx.client.get_project_dashboard(&pid);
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
        .add_project_deliverable(&pid, &a, &4000, &10, &ids(&env, &[]), &None);
    ctx.client
        .add_project_deliverable(&pid, &b, &3000, &20, &ids(&env, &[1]), &None);

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    changes.push_back(setup::update(2, Some(3500), None, None));
    changes.push_back(setup::create(&b, 2000, 30, ids(&env, &[])));
    let aid = ctx.client.propose_scope_amendment(&pid, &changes, &None);
    ctx.client.sign_scope_amendment(&pid, &aid, &ctx.funder);
    ctx.client.sign_scope_amendment(&pid, &aid, &a);
    ctx.client.sign_scope_amendment(&pid, &aid, &b);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 3500);
    assert!(ctx.client.credit_bell_deposit_receipt(
        &pid,
        &aid,
        &receipt(&env, 1),
        &3500,
        &no_alloc(&env),
    ));

    ctx.client.approve_deliverable_work(&pid, &3, &ctx.funder);
    let refundable = ctx.client.cancel_project_and_settle(&pid, &false);
    assert_eq!(refundable, 1500);

    assert_eq!(balance(&env, &ctx.token, &b), 2000);
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE - 2000
    );
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 0);

    let dash = ctx.client.get_project_dashboard(&pid);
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

    let second = ctx.client.try_cancel_project_and_settle(&pid, &false);
    assert_eq!(second, Err(Ok(AdendaError::InvalidChange)));
    assert!(ctx.client.get_project_details(&pid).cancelled);
}
