extern crate std;

use soroban_sdk::{
    Address, Env, Vec,
    testutils::{Address as _, Ledger as _},
};

use crate::core::types::{NodeStatus, REVIEW_WINDOW_SECS};
use crate::error::AdendaError;
use crate::tests::setup::{self, alloc, balance, hash32, ids, push_usdc, receipt};

#[test]
fn optimistic_delivery_timelock_finalizes_after_7_days_and_releases() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000);
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    let payee = Address::generate(&env);
    ctx.client
        .add_project_deliverable(&pid, &payee, &4_000, &1_000_000, &ids(&env, &[]), &None);

    assert_eq!(
        ctx.client.try_submit_deliverable_work(&pid, &1, &None),
        Err(Ok(AdendaError::NotApprovable))
    );

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 4_000);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &4_000,
        &alloc(&env, 1, 4_000),
    );
    assert_eq!(
        ctx.client.get_deliverable_details(&pid, &1).status,
        NodeStatus::Funded
    );

    let evidence = Some(hash32(&env, 0xAB));
    let review_deadline = ctx.client.submit_deliverable_work(&pid, &1, &evidence);
    assert_eq!(review_deadline, 1_000 + REVIEW_WINDOW_SECS);

    let dash = ctx.client.get_project_dashboard(&pid);
    let view = dash.nodes.get(0).unwrap();
    assert_eq!(view.status, NodeStatus::Delivered);
    assert_eq!(view.delivered_at, 1_000);
    assert_eq!(view.review_deadline, 1_000 + REVIEW_WINDOW_SECS);
    assert_eq!(view.evidence_hash, evidence);
    assert_eq!(dash.at_risk, 1);

    env.ledger().set_timestamp(1_000 + REVIEW_WINDOW_SECS - 1);
    assert_eq!(
        ctx.client.try_finalize_deliverable_review(&pid, &1),
        Err(Ok(AdendaError::ReviewWindowActive))
    );

    env.ledger().set_timestamp(1_000 + REVIEW_WINDOW_SECS);
    ctx.client.finalize_deliverable_review(&pid, &1);

    let dash = ctx.client.get_project_dashboard(&pid);
    let view = dash.nodes.get(0).unwrap();
    assert_eq!(view.status, NodeStatus::Approved);
    assert_eq!(view.review_deadline, 0);
    assert_eq!(dash.at_risk, 0);

    ctx.client.release_approved_payments(&pid, &ids(&env, &[1]));
    assert_eq!(balance(&env, &ctx.token, &payee), 4_000);
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 0);
}

#[test]
fn dispute_within_window_blocks_finalize_and_dispute_after_window_fails() {
    let env = Env::default();
    env.ledger().set_timestamp(2_000);
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    let payee = Address::generate(&env);
    ctx.client
        .add_project_deliverable(&pid, &payee, &4_000, &2_000_000, &ids(&env, &[]), &None);
    ctx.client
        .add_project_deliverable(&pid, &payee, &3_000, &2_000_000, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 7_000);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &7_000,
        &Vec::from_array(&env, [(1u64, 4_000i128), (2, 3_000)]),
    );

    ctx.client.submit_deliverable_work(&pid, &1, &None);
    ctx.client.submit_deliverable_work(&pid, &2, &None);

    env.ledger().set_timestamp(2_000 + 3_600);
    ctx.client
        .open_deliverable_dispute(&pid, &1, &Some(hash32(&env, 0xCD)));

    let dash = ctx.client.get_project_dashboard(&pid);
    let view1 = dash.nodes.get(0).unwrap();
    assert_eq!(view1.status, NodeStatus::Disputed);
    assert_eq!(view1.review_deadline, 0);
    assert_eq!(dash.at_risk, 2);

    env.ledger().set_timestamp(2_000 + REVIEW_WINDOW_SECS);
    assert_eq!(
        ctx.client.try_finalize_deliverable_review(&pid, &1),
        Err(Ok(AdendaError::NotApprovable))
    );

    assert_eq!(
        ctx.client.try_open_deliverable_dispute(&pid, &2, &None),
        Err(Ok(AdendaError::ReviewWindowExpired))
    );
}

#[test]
fn disputed_node_can_be_resubmitted_and_approved_early() {
    let env = Env::default();
    env.ledger().set_timestamp(5_000);
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    let payee = Address::generate(&env);
    ctx.client
        .add_project_deliverable(&pid, &payee, &5_000, &2_000_000, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 5_000);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &5_000,
        &alloc(&env, 1, 5_000),
    );

    ctx.client.submit_deliverable_work(&pid, &1, &None);
    env.ledger().set_timestamp(6_000);
    ctx.client.open_deliverable_dispute(&pid, &1, &None);

    env.ledger().set_timestamp(10_000);
    let new_deadline = ctx.client.submit_deliverable_work(&pid, &1, &None);
    assert_eq!(new_deadline, 10_000 + REVIEW_WINDOW_SECS);

    ctx.client.approve_deliverable_work(&pid, &1, &ctx.funder);
    ctx.client.release_approved_payments(&pid, &ids(&env, &[1]));

    assert_eq!(balance(&env, &ctx.token, &payee), 5_000);
    assert_eq!(
        ctx.client
            .get_project_dashboard(&pid)
            .nodes
            .get(0)
            .unwrap()
            .status,
        NodeStatus::Released
    );
}

#[test]
fn arbiter_resolves_disputes_and_unauthorized_is_rejected() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000);
    let ctx = setup::init(&env);
    let arbiter = Address::generate(&env);
    let payee = Address::generate(&env);

    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &Some(arbiter.clone()),
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    ctx.client
        .add_project_deliverable(&pid, &payee, &4_000, &2_000_000, &ids(&env, &[]), &None);
    ctx.client
        .add_project_deliverable(&pid, &payee, &3_000, &2_000_000, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 7_000);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &7_000,
        &Vec::from_array(&env, [(1u64, 4_000i128), (2, 3_000)]),
    );

    assert_eq!(
        ctx.client.try_resolve_deliverable_dispute(&pid, &1, &true),
        Err(Ok(AdendaError::NotDisputed))
    );

    let ev1 = Some(hash32(&env, 1));
    let ev2 = Some(hash32(&env, 2));
    ctx.client.submit_deliverable_work(&pid, &1, &ev1);
    ctx.client.submit_deliverable_work(&pid, &2, &ev2);
    ctx.client.open_deliverable_dispute(&pid, &1, &None);
    ctx.client.open_deliverable_dispute(&pid, &2, &None);

    assert_eq!(
        ctx.client.resolve_deliverable_dispute(&pid, &1, &true),
        NodeStatus::Approved
    );
    assert_eq!(
        ctx.client.resolve_deliverable_dispute(&pid, &2, &false),
        NodeStatus::Funded
    );
    let view2 = ctx.client.get_project_dashboard(&pid).nodes.get(1).unwrap();
    assert_eq!(view2.status, NodeStatus::Funded);
    assert_eq!(view2.delivered_at, 0);
    assert_eq!(view2.review_deadline, 0);
    assert_eq!(view2.evidence_hash, None);

    let pid_no_arb = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    ctx.client.add_project_deliverable(
        &pid_no_arb,
        &payee,
        &2_000,
        &2_000_000,
        &ids(&env, &[]),
        &None,
    );
    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 2_000);
    ctx.client.credit_bell_deposit_receipt(
        &pid_no_arb,
        &0,
        &receipt(&env, 2),
        &2_000,
        &alloc(&env, 1, 2_000),
    );
    ctx.client.submit_deliverable_work(&pid_no_arb, &1, &None);
    ctx.client.open_deliverable_dispute(&pid_no_arb, &1, &None);
    assert_eq!(
        ctx.client
            .try_resolve_deliverable_dispute(&pid_no_arb, &1, &true),
        Err(Ok(AdendaError::Unauthorized))
    );
}

#[test]
fn active_delivery_blocks_2_of_2_cancel_but_arbiter_can_cancel() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000);
    let ctx = setup::init(&env);
    let arbiter = Address::generate(&env);
    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &Some(arbiter),
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    let payee = Address::generate(&env);
    ctx.client
        .add_project_deliverable(&pid, &payee, &4_000, &2_000_000, &ids(&env, &[]), &None);
    ctx.client
        .add_project_deliverable(&pid, &payee, &3_000, &2_000_000, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 7_000);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &7_000,
        &Vec::from_array(&env, [(1u64, 4_000i128), (2, 3_000)]),
    );

    ctx.client.submit_deliverable_work(&pid, &1, &None);
    ctx.client.submit_deliverable_work(&pid, &2, &None);
    ctx.client.open_deliverable_dispute(&pid, &2, &None);

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, None, Some(3_000_000), None));
    let aid = ctx.client.propose_scope_amendment(&pid, &changes, &None);
    ctx.client.sign_scope_amendment(&pid, &aid, &ctx.funder);
    assert!(ctx.client.sign_scope_amendment(&pid, &aid, &payee));

    let view1 = ctx.client.get_project_dashboard(&pid).nodes.get(0).unwrap();
    assert_eq!(view1.status, NodeStatus::Funded);
    assert_eq!(view1.delivered_at, 0);
    assert_eq!(view1.review_deadline, 0);

    ctx.client.submit_deliverable_work(&pid, &1, &None);
    assert_eq!(
        ctx.client.try_cancel_project_and_settle(&pid, &false),
        Err(Ok(AdendaError::ActiveDeliveryOrDispute))
    );

    let refunded = ctx.client.cancel_project_and_settle(&pid, &true);
    assert_eq!(refunded, 7_000);
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 0);
}
