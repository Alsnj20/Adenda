extern crate std;

use soroban_sdk::{
    Address, Env, Vec,
    testutils::{Address as _, Ledger as _},
};

use crate::core::types::{NodeStatus, PayoutMode, REVIEW_WINDOW_SECS};
use crate::error::AdendaError;
use crate::tests::setup::{
    self, INITIAL_FUNDER_BALANCE, alloc, balance, hash32, ids, no_alloc, push_usdc, receipt,
};

#[test]
fn scenario_five_providers_diamond_dag_with_fee() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000);
    let (_platform_admin, funder, treasury, client, token) = setup::init_with_fee(&env, 30);
    let admin = Address::generate(&env);
    let p1 = Address::generate(&env);
    let p2 = Address::generate(&env);
    let p3 = Address::generate(&env);
    let p4 = Address::generate(&env);
    let p5 = Address::generate(&env);

    let pid = client.create_project(&admin, &funder, &None, &PayoutMode::ByDeliverable, &None);
    client.add_project_deliverable(&pid, &p1, &10_000, &100_000, &ids(&env, &[]), &None);
    client.add_project_deliverable(&pid, &p2, &20_000, &200_000, &ids(&env, &[1]), &None);
    client.add_project_deliverable(&pid, &p3, &30_000, &200_000, &ids(&env, &[1]), &None);
    client.add_project_deliverable(&pid, &p4, &40_000, &300_000, &ids(&env, &[2, 3]), &None);
    client.add_project_deliverable(&pid, &p5, &50_000, &100_000, &ids(&env, &[]), &None);

    push_usdc(&env, &token, &funder, &client.address, 150_000);
    let allocations = Vec::from_array(
        &env,
        [
            (1u64, 10_000i128),
            (2, 20_000),
            (3, 30_000),
            (4, 40_000),
            (5, 50_000),
        ],
    );
    assert!(!client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &150_000,
        &allocations,
    ));

    assert_eq!(
        client.try_submit_deliverable_work(&pid, &2, &None),
        Err(Ok(AdendaError::DependencyNotApproved))
    );
    assert_eq!(
        client.try_submit_deliverable_work(&pid, &3, &None),
        Err(Ok(AdendaError::DependencyNotApproved))
    );
    assert_eq!(
        client.try_submit_deliverable_work(&pid, &4, &None),
        Err(Ok(AdendaError::DependencyNotApproved))
    );

    client.submit_deliverable_work(&pid, &5, &Some(hash32(&env, 5)));
    client.approve_deliverable_work(&pid, &5, &funder);
    client.release_approved_payments(&pid, &ids(&env, &[5]));
    assert_eq!(balance(&env, &token, &p5), 49_850);
    assert_eq!(balance(&env, &token, &treasury), 150);

    client.submit_deliverable_work(&pid, &1, &Some(hash32(&env, 1)));
    client.approve_deliverable_work(&pid, &1, &funder);

    client.submit_deliverable_work(&pid, &2, &Some(hash32(&env, 2)));
    client.submit_deliverable_work(&pid, &3, &Some(hash32(&env, 3)));
    assert_eq!(
        client.try_submit_deliverable_work(&pid, &4, &None),
        Err(Ok(AdendaError::DependencyNotApproved))
    );

    client.approve_deliverable_work(&pid, &2, &funder);
    assert_eq!(
        client.try_submit_deliverable_work(&pid, &4, &None),
        Err(Ok(AdendaError::DependencyNotApproved))
    );

    client.approve_deliverable_work(&pid, &3, &funder);
    client.submit_deliverable_work(&pid, &4, &Some(hash32(&env, 4)));
    client.approve_deliverable_work(&pid, &4, &funder);

    client.release_approved_payments(&pid, &ids(&env, &[1, 2, 3, 4]));

    assert_eq!(balance(&env, &token, &p1), 9_970);
    assert_eq!(balance(&env, &token, &p2), 19_940);
    assert_eq!(balance(&env, &token, &p3), 29_910);
    assert_eq!(balance(&env, &token, &p4), 39_880);
    assert_eq!(balance(&env, &token, &p5), 49_850);
    assert_eq!(balance(&env, &token, &treasury), 450);
    assert_eq!(balance(&env, &token, &client.address), 0);
    assert_eq!(client.get_project_allocated_balance(&pid), 0);

    env.set_auths(&[]);
    client.complete_project(&pid);
    assert!(env.auths().is_empty());
    assert!(client.get_project_details(&pid).completed);
}

#[test]
fn scenario_two_chained_amendments_v1_v2_v3_with_cascade_reset() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000);
    let (_platform_admin, funder, treasury, client, token) = setup::init_with_fee(&env, 30);
    let admin = Address::generate(&env);
    let p1 = Address::generate(&env);
    let p2 = Address::generate(&env);
    let p3 = Address::generate(&env);
    let p4 = Address::generate(&env);
    let p5 = Address::generate(&env);

    let pid = client.create_project(&admin, &funder, &None, &PayoutMode::ByDeliverable, &None);
    client.add_project_deliverable(&pid, &p1, &40_000, &100_000, &ids(&env, &[]), &None);
    client.add_project_deliverable(&pid, &p2, &30_000, &200_000, &ids(&env, &[1]), &None);
    client.add_project_deliverable(&pid, &p3, &30_000, &300_000, &ids(&env, &[2]), &None);

    push_usdc(&env, &token, &funder, &client.address, 100_000);
    let genesis_alloc = Vec::from_array(&env, [(1u64, 40_000i128), (2, 30_000), (3, 30_000)]);
    client.credit_bell_deposit_receipt(&pid, &0, &receipt(&env, 1), &100_000, &genesis_alloc);

    client.submit_deliverable_work(&pid, &1, &Some(hash32(&env, 1)));
    client.approve_deliverable_work(&pid, &1, &funder);
    client.submit_deliverable_work(&pid, &2, &Some(hash32(&env, 2)));
    assert_eq!(
        client.get_deliverable_details(&pid, &2).status,
        NodeStatus::Delivered
    );
    assert_eq!(client.get_deliverable_details(&pid, &2).delivered_at, 1_000);

    let mut changes_v2 = Vec::new(&env);
    changes_v2.push_back(setup::update(1, Some(50_000), None, None));
    changes_v2.push_back(setup::create(&p4, 20_000, 400_000, ids(&env, &[2])));
    let aid1 = client.propose_scope_amendment(&pid, &changes_v2, &None);
    client.sign_scope_amendment(&pid, &aid1, &funder);
    client.sign_scope_amendment(&pid, &aid1, &p1);
    client.sign_scope_amendment(&pid, &aid1, &p2);
    client.sign_scope_amendment(&pid, &aid1, &p3);
    client.sign_scope_amendment(&pid, &aid1, &p4);

    push_usdc(&env, &token, &funder, &client.address, 30_000);
    assert!(client.credit_bell_deposit_receipt(
        &pid,
        &aid1,
        &receipt(&env, 2),
        &30_000,
        &no_alloc(&env),
    ));

    assert_eq!(client.get_project_details(&pid).version, 2);
    let n1 = client.get_deliverable_details(&pid, &1);
    assert_eq!(n1.status, NodeStatus::Funded);
    assert_eq!(n1.amount, 50_000);
    let n2 = client.get_deliverable_details(&pid, &2);
    assert_eq!(n2.status, NodeStatus::Funded);
    assert_eq!(n2.delivered_at, 0);
    assert_eq!(n2.evidence_hash, None);

    let mut changes_v3 = Vec::new(&env);
    changes_v3.push_back(setup::update(3, Some(25_000), None, None));
    changes_v3.push_back(setup::create(&p5, 15_000, 500_000, ids(&env, &[4])));
    let aid2 = client.propose_scope_amendment(&pid, &changes_v3, &None);
    client.sign_scope_amendment(&pid, &aid2, &funder);
    client.sign_scope_amendment(&pid, &aid2, &p3);
    client.sign_scope_amendment(&pid, &aid2, &p5);

    push_usdc(&env, &token, &funder, &client.address, 15_000);
    assert!(client.credit_bell_deposit_receipt(
        &pid,
        &aid2,
        &receipt(&env, 3),
        &15_000,
        &no_alloc(&env),
    ));

    let proj_v3 = client.get_project_details(&pid);
    assert_eq!(proj_v3.version, 3);
    assert_eq!(proj_v3.node_count, 5);
    assert_eq!(
        balance(&env, &token, &funder),
        INITIAL_FUNDER_BALANCE - 140_000
    );

    client.submit_deliverable_work(&pid, &1, &Some(hash32(&env, 11)));
    client.approve_deliverable_work(&pid, &1, &funder);
    client.submit_deliverable_work(&pid, &2, &Some(hash32(&env, 12)));
    client.approve_deliverable_work(&pid, &2, &funder);
    client.submit_deliverable_work(&pid, &3, &Some(hash32(&env, 13)));
    client.approve_deliverable_work(&pid, &3, &funder);
    client.submit_deliverable_work(&pid, &4, &Some(hash32(&env, 14)));
    client.approve_deliverable_work(&pid, &4, &funder);
    client.submit_deliverable_work(&pid, &5, &Some(hash32(&env, 15)));
    client.approve_deliverable_work(&pid, &5, &funder);

    client.release_approved_payments(&pid, &ids(&env, &[1, 2, 3, 4, 5]));

    assert_eq!(balance(&env, &token, &p1), 49_850);
    assert_eq!(balance(&env, &token, &p2), 29_910);
    assert_eq!(balance(&env, &token, &p3), 24_925);
    assert_eq!(balance(&env, &token, &p4), 19_940);
    assert_eq!(balance(&env, &token, &p5), 14_955);
    assert_eq!(balance(&env, &token, &treasury), 420);
    assert_eq!(
        balance(&env, &token, &funder),
        INITIAL_FUNDER_BALANCE - 140_000
    );
    assert_eq!(balance(&env, &token, &client.address), 0);
    assert_eq!(client.get_project_allocated_balance(&pid), 0);

    env.set_auths(&[]);
    client.complete_project(&pid);
    assert!(client.get_project_details(&pid).completed);
}

#[test]
fn scenario_dispute_resubmit_timelock_7d_and_arbiter_cancel() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000);
    let ctx = setup::init(&env);
    let arbiter = Address::generate(&env);
    let p1 = Address::generate(&env);
    let p2 = Address::generate(&env);

    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &Some(arbiter.clone()),
        &PayoutMode::ByDeliverable,
        &None,
    );
    ctx.client
        .add_project_deliverable(&pid, &p1, &4_000, &1_000_000, &ids(&env, &[]), &None);
    ctx.client
        .add_project_deliverable(&pid, &p2, &6_000, &2_000_000, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 10_000);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &10_000,
        &Vec::from_array(&env, [(1u64, 4_000i128), (2, 6_000)]),
    );

    ctx.client
        .submit_deliverable_work(&pid, &1, &Some(hash32(&env, 1)));
    env.ledger().set_timestamp(2_000);
    ctx.client
        .open_deliverable_dispute(&pid, &1, &Some(hash32(&env, 2)));
    assert_eq!(
        ctx.client.try_cancel_project_and_settle(&pid, &false),
        Err(Ok(AdendaError::ActiveDeliveryOrDispute))
    );

    env.ledger().set_timestamp(3_000);
    ctx.client
        .submit_deliverable_work(&pid, &1, &Some(hash32(&env, 3)));
    env.ledger().set_timestamp(3_000 + REVIEW_WINDOW_SECS);
    ctx.client.finalize_deliverable_review(&pid, &1);
    ctx.client.release_approved_payments(&pid, &ids(&env, &[1]));
    assert_eq!(balance(&env, &ctx.token, &p1), 4_000);

    ctx.client
        .submit_deliverable_work(&pid, &2, &Some(hash32(&env, 4)));
    ctx.client
        .open_deliverable_dispute(&pid, &2, &Some(hash32(&env, 5)));
    let resolved = ctx.client.resolve_deliverable_dispute(&pid, &2, &false);
    assert_eq!(resolved, NodeStatus::Funded);

    let refunded = ctx.client.cancel_project_and_settle(&pid, &true);
    assert_eq!(refunded, 6_000);
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE - 4_000
    );
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 0);
    assert_eq!(ctx.client.get_project_allocated_balance(&pid), 0);
    assert!(ctx.client.get_project_details(&pid).cancelled);
}

#[test]
fn scenario_bell_overdeposit_refund_and_cancelled_amendment() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000);
    let ctx = setup::init(&env);
    let p1 = Address::generate(&env);

    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &PayoutMode::ByDeliverable,
        &None,
    );
    ctx.client
        .add_project_deliverable(&pid, &p1, &5_000, &100_000, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 5_500);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &5_000,
        &alloc(&env, 1, 5_000),
    );
    ctx.client
        .refund_bell_deposit_receipt(&pid, &receipt(&env, 2), &ctx.funder, &500);
    assert_eq!(
        ctx.client
            .try_refund_bell_deposit_receipt(&pid, &receipt(&env, 2), &ctx.funder, &500),
        Err(Ok(AdendaError::AlreadyExecuted))
    );
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE - 5_000
    );

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(6_000), None, None));
    let aid1 = ctx.client.propose_scope_amendment(&pid, &changes, &None);
    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 400);
    assert!(!ctx.client.credit_bell_deposit_receipt(
        &pid,
        &aid1,
        &receipt(&env, 3),
        &400,
        &no_alloc(&env),
    ));

    let refunded = ctx.client.cancel_scope_amendment(&pid, &aid1, &ctx.funder);
    assert_eq!(refunded, 400);
    assert_eq!(
        ctx.client.get_project_details(&pid).pending_amendment_id,
        None
    );
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE - 5_000
    );

    let aid2 = ctx.client.propose_scope_amendment(&pid, &changes, &None);
    assert_eq!(aid2, 2);
    assert_eq!(
        ctx.client.get_project_details(&pid).pending_amendment_id,
        Some(2)
    );
}

#[test]
fn scenario_all_or_nothing_three_providers() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000);
    let (_platform_admin, funder, treasury, client, token) = setup::init_with_fee(&env, 30);
    let admin = Address::generate(&env);
    let p1 = Address::generate(&env);
    let p2 = Address::generate(&env);
    let p3 = Address::generate(&env);

    let pid = client.create_project(&admin, &funder, &None, &PayoutMode::AllOrNothing, &None);
    client.add_project_deliverable(&pid, &p1, &10_000, &100_000, &ids(&env, &[]), &None);
    client.add_project_deliverable(&pid, &p2, &20_000, &100_000, &ids(&env, &[]), &None);
    client.add_project_deliverable(&pid, &p3, &30_000, &100_000, &ids(&env, &[]), &None);

    push_usdc(&env, &token, &funder, &client.address, 60_000);
    let allocations = Vec::from_array(&env, [(1u64, 10_000i128), (2, 20_000), (3, 30_000)]);
    client.credit_bell_deposit_receipt(&pid, &0, &receipt(&env, 1), &60_000, &allocations);

    client.approve_deliverable_work(&pid, &1, &funder);
    client.approve_deliverable_work(&pid, &2, &funder);
    assert_eq!(
        client.try_release_approved_payments(&pid, &ids(&env, &[1, 2])),
        Err(Ok(AdendaError::AllDeliverablesRequired))
    );

    client.approve_deliverable_work(&pid, &3, &funder);
    client.release_approved_payments(&pid, &ids(&env, &[1, 2, 3]));

    assert_eq!(balance(&env, &token, &p1), 9_970);
    assert_eq!(balance(&env, &token, &p2), 19_940);
    assert_eq!(balance(&env, &token, &p3), 29_910);
    assert_eq!(balance(&env, &token, &treasury), 180);
    assert_eq!(client.get_project_allocated_balance(&pid), 0);

    env.set_auths(&[]);
    client.complete_project(&pid);
    assert!(client.get_project_details(&pid).completed);
}

#[test]
fn scenario_chained_new_deliverables_conflict_of_interest_and_missing_project_refund() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000);
    let ctx = setup::init(&env);
    let arbiter = Address::generate(&env);
    let p1 = Address::generate(&env);
    let p2 = Address::generate(&env);
    let p3 = Address::generate(&env);

    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &Some(arbiter.clone()),
        &PayoutMode::ByDeliverable,
        &None,
    );
    assert_eq!(
        ctx.client.try_add_project_deliverable(
            &pid,
            &arbiter,
            &1_000,
            &100_000,
            &ids(&env, &[]),
            &None,
        ),
        Err(Ok(AdendaError::InvalidChange))
    );
    ctx.client
        .add_project_deliverable(&pid, &p1, &1_000, &100_000, &ids(&env, &[]), &None);

    let mut bad_changes = Vec::new(&env);
    bad_changes.push_back(setup::create(&arbiter, 2_000, 200_000, ids(&env, &[1])));
    assert_eq!(
        ctx.client
            .try_propose_scope_amendment(&pid, &bad_changes, &None),
        Err(Ok(AdendaError::InvalidChange))
    );

    let mut chained_changes = Vec::new(&env);
    chained_changes.push_back(setup::create(&p2, 2_000, 200_000, ids(&env, &[1])));
    chained_changes.push_back(setup::create(&p3, 3_000, 300_000, ids(&env, &[2])));
    let aid = ctx
        .client
        .propose_scope_amendment(&pid, &chained_changes, &None);
    ctx.client.sign_scope_amendment(&pid, &aid, &ctx.funder);
    ctx.client.sign_scope_amendment(&pid, &aid, &p2);
    ctx.client.sign_scope_amendment(&pid, &aid, &p3);
    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 5_000);
    assert!(ctx.client.credit_bell_deposit_receipt(
        &pid,
        &aid,
        &receipt(&env, 1),
        &5_000,
        &no_alloc(&env),
    ));

    let n3 = ctx.client.get_deliverable_details(&pid, &3);
    assert_eq!(n3.dependencies, ids(&env, &[2]));
    assert_eq!(n3.status, NodeStatus::Funded);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 100);
    assert_eq!(
        ctx.client
            .try_refund_bell_deposit_receipt(&999, &receipt(&env, 99), &ctx.funder, &100),
        Err(Ok(AdendaError::ProjectNotFound))
    );
}
