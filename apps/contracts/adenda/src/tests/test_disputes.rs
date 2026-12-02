extern crate std;

use soroban_sdk::{
    Address, Env, Vec,
    testutils::{Address as _, Ledger as _},
};

use crate::core::types::{NodeStatus, REVIEW_WINDOW_SECS};
use crate::error::AdendaError;
use crate::tests::setup::{self, balance, ids, push_usdc};

#[test]
fn optimistic_delivery_timelock_finalizes_after_7_days_and_releases() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000);
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &None);
    let payee = Address::generate(&env);
    ctx.client
        .add_node(&pid, &payee, &4_000, &1_000_000, &ids(&env, &[]));

    // Draft node cannot be delivered.
    assert_eq!(
        ctx.client.try_submit_delivery(&pid, &1),
        Err(Ok(AdendaError::NotApprovable))
    );

    // Fund node 1.
    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 4_000);
    assert_eq!(
        ctx.client.claim_node_deposit(&pid, &1, &4_000),
        NodeStatus::Funded
    );

    // Provider submits delivery at t = 1_000.
    let review_deadline = ctx.client.submit_delivery(&pid, &1);
    assert_eq!(review_deadline, 1_000 + REVIEW_WINDOW_SECS);

    // Verify dashboard view fields while Delivered.
    let dash = ctx.client.get_dashboard(&pid);
    let view = dash.nodes.get(0).unwrap();
    assert_eq!(view.status, NodeStatus::Delivered);
    assert_eq!(view.delivered_at, 1_000);
    assert_eq!(view.review_deadline, 1_000 + REVIEW_WINDOW_SECS);
    assert_eq!(dash.at_risk, 1);

    // Finalize before 7 days elapse fails with ReviewWindowActive (405).
    env.ledger().set_timestamp(1_000 + REVIEW_WINDOW_SECS - 1);
    assert_eq!(
        ctx.client.try_finalize_delivery(&pid, &1),
        Err(Ok(AdendaError::ReviewWindowActive))
    );

    // Advance ledger to exact 7-day mark (+604_800s): finalize succeeds!
    env.ledger().set_timestamp(1_000 + REVIEW_WINDOW_SECS);
    ctx.client.finalize_delivery(&pid, &1);

    let dash = ctx.client.get_dashboard(&pid);
    let view = dash.nodes.get(0).unwrap();
    assert_eq!(view.status, NodeStatus::Approved);
    assert_eq!(view.review_deadline, 0);
    assert_eq!(dash.at_risk, 0);

    // Permissionless release_batch pays provider.
    ctx.client.release_batch(&pid, &ids(&env, &[1]));
    assert_eq!(balance(&env, &ctx.token, &payee), 4_000);
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 0);
}

#[test]
fn dispute_within_window_blocks_finalize_and_dispute_after_window_fails() {
    let env = Env::default();
    env.ledger().set_timestamp(2_000);
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &None);
    let payee = Address::generate(&env);
    ctx.client
        .add_node(&pid, &payee, &4_000, &2_000_000, &ids(&env, &[]));
    ctx.client
        .add_node(&pid, &payee, &3_000, &2_000_000, &ids(&env, &[]));

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 7_000);
    ctx.client.claim_node_deposit(&pid, &1, &4_000);
    ctx.client.claim_node_deposit(&pid, &2, &3_000);

    // Deliver both nodes at t = 2_000.
    ctx.client.submit_delivery(&pid, &1);
    ctx.client.submit_delivery(&pid, &2);

    // Client disputes node 1 within the 7-day window.
    env.ledger().set_timestamp(2_000 + 3_600);
    ctx.client.dispute_node(&pid, &1);

    let dash = ctx.client.get_dashboard(&pid);
    let view1 = dash.nodes.get(0).unwrap();
    assert_eq!(view1.status, NodeStatus::Disputed);
    assert_eq!(view1.review_deadline, 0);
    assert_eq!(dash.at_risk, 2);

    // Even after 7 days pass, disputed node 1 cannot be finalized.
    env.ledger().set_timestamp(2_000 + REVIEW_WINDOW_SECS);
    assert_eq!(
        ctx.client.try_finalize_delivery(&pid, &1),
        Err(Ok(AdendaError::NotApprovable))
    );

    // Node 2's 7-day window has expired, so client cannot retroactively dispute it.
    assert_eq!(
        ctx.client.try_dispute_node(&pid, &2),
        Err(Ok(AdendaError::ReviewWindowExpired))
    );
}

#[test]
fn disputed_node_can_be_resubmitted_and_approved_early() {
    let env = Env::default();
    env.ledger().set_timestamp(5_000);
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &None);
    let payee = Address::generate(&env);
    ctx.client
        .add_node(&pid, &payee, &5_000, &2_000_000, &ids(&env, &[]));

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 5_000);
    ctx.client.claim_node_deposit(&pid, &1, &5_000);

    // Deliver -> Dispute -> Provider re-submits fixed work -> Client approves early.
    ctx.client.submit_delivery(&pid, &1);
    env.ledger().set_timestamp(6_000);
    ctx.client.dispute_node(&pid, &1);

    env.ledger().set_timestamp(10_000);
    let new_deadline = ctx.client.submit_delivery(&pid, &1);
    assert_eq!(new_deadline, 10_000 + REVIEW_WINDOW_SECS);

    // Client approves early before the new 7-day window elapses.
    ctx.client.approve_node(&pid, &1, &ctx.funder);
    ctx.client.release_batch(&pid, &ids(&env, &[1]));

    assert_eq!(balance(&env, &ctx.token, &payee), 5_000);
    assert_eq!(
        ctx.client.get_dashboard(&pid).nodes.get(0).unwrap().status,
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

    // Project WITH arbiter.
    let pid = ctx
        .client
        .create_project(&ctx.admin, &ctx.funder, &Some(arbiter.clone()));
    ctx.client
        .add_node(&pid, &payee, &4_000, &2_000_000, &ids(&env, &[]));
    ctx.client
        .add_node(&pid, &payee, &3_000, &2_000_000, &ids(&env, &[]));

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 7_000);
    ctx.client.claim_node_deposit(&pid, &1, &4_000);
    ctx.client.claim_node_deposit(&pid, &2, &3_000);

    // Cannot resolve a node that is not Disputed.
    assert_eq!(
        ctx.client.try_resolve_dispute(&pid, &1, &true),
        Err(Ok(AdendaError::NotDisputed))
    );

    // Deliver and dispute both nodes.
    ctx.client.submit_delivery(&pid, &1);
    ctx.client.submit_delivery(&pid, &2);
    ctx.client.dispute_node(&pid, &1);
    ctx.client.dispute_node(&pid, &2);

    // Arbiter resolves node 1 with approve = true -> Approved.
    assert_eq!(
        ctx.client.resolve_dispute(&pid, &1, &true),
        NodeStatus::Approved
    );

    // Arbiter resolves node 2 with approve = false -> Funded with delivered_at = 0.
    assert_eq!(
        ctx.client.resolve_dispute(&pid, &2, &false),
        NodeStatus::Funded
    );
    let view2 = ctx.client.get_dashboard(&pid).nodes.get(1).unwrap();
    assert_eq!(view2.status, NodeStatus::Funded);
    assert_eq!(view2.delivered_at, 0);
    assert_eq!(view2.review_deadline, 0);

    // Project WITHOUT arbiter: resolve_dispute fails with Unauthorized.
    let pid_no_arb = ctx.client.create_project(&ctx.admin, &ctx.funder, &None);
    ctx.client
        .add_node(&pid_no_arb, &payee, &2_000, &2_000_000, &ids(&env, &[]));
    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 2_000);
    ctx.client.claim_node_deposit(&pid_no_arb, &1, &2_000);
    ctx.client.submit_delivery(&pid_no_arb, &1);
    ctx.client.dispute_node(&pid_no_arb, &1);
    assert_eq!(
        ctx.client.try_resolve_dispute(&pid_no_arb, &1, &true),
        Err(Ok(AdendaError::Unauthorized))
    );
}

#[test]
fn amendment_and_cancel_handle_delivered_and_disputed_nodes() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000);
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &None);
    let payee = Address::generate(&env);
    ctx.client
        .add_node(&pid, &payee, &4_000, &2_000_000, &ids(&env, &[]));
    ctx.client
        .add_node(&pid, &payee, &3_000, &2_000_000, &ids(&env, &[]));

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 7_000);
    ctx.client.claim_node_deposit(&pid, &1, &4_000);
    ctx.client.claim_node_deposit(&pid, &2, &3_000);

    ctx.client.submit_delivery(&pid, &1);
    ctx.client.submit_delivery(&pid, &2);
    ctx.client.dispute_node(&pid, &2);

    // Amendment touching Delivered node 1 resets delivered_at = 0 and status = Funded.
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, None, Some(3_000_000), None));
    let aid = ctx.client.create_amendment(&pid, &changes);
    ctx.client.sign_amendment(&pid, &aid, &ctx.funder);
    assert_eq!(ctx.client.sign_amendment(&pid, &aid, &payee), true);

    let view1 = ctx.client.get_dashboard(&pid).nodes.get(0).unwrap();
    assert_eq!(view1.status, NodeStatus::Funded);
    assert_eq!(view1.delivered_at, 0);
    assert_eq!(view1.review_deadline, 0);

    // Re-deliver node 1, then cancel_project: both Delivered (1) and Disputed (2) refund funder.
    ctx.client.submit_delivery(&pid, &1);
    let refunded = ctx.client.cancel_project(&pid, &false);
    assert_eq!(refunded, 7_000);
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 0);
}
