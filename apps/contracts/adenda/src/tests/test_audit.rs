extern crate std;

use soroban_sdk::{Address, Env, Vec, testutils::Address as _};

use crate::core::types::{NodeChange, PayoutMode};
use crate::error::AdendaError;
use crate::modules::vault_adapter;
use crate::tests::setup::{self, INITIAL_FUNDER_BALANCE, balance, hash32, ids, push_usdc};

#[test]
fn per_project_solvency_isolation() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let p1 = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    let p2 = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    let payee = Address::generate(&env);
    ctx.client
        .add_node(&p1, &payee, &1_000, &10, &ids(&env, &[]), &None);
    ctx.client
        .add_node(&p2, &payee, &5_000, &10, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 6_000);
    ctx.client.claim_node_deposit(&p1, &1, &1_000);
    ctx.client.claim_node_deposit(&p2, &1, &5_000);

    assert_eq!(ctx.client.get_project_allocated(&p1), 1_000);
    assert_eq!(ctx.client.get_project_allocated(&p2), 5_000);

    let res = env.as_contract(&ctx.contract_id, || {
        vault_adapter::pay(&env, p1, &ctx.token, &payee, 1_500)
    });
    assert_eq!(res, Err(AdendaError::ProjectUnderfunded));
    assert_eq!(ctx.client.get_project_allocated(&p1), 1_000);
    assert_eq!(ctx.client.get_project_allocated(&p2), 5_000);
}

#[test]
fn pending_amendment_lock_and_cancel_amendment_refund() {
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
    let stranger = Address::generate(&env);
    ctx.client
        .add_node(&pid, &a, &4_000, &10, &ids(&env, &[]), &None);

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5_000), None, None));
    let aid1 = ctx.client.create_amendment(&pid, &changes, &None);
    assert_eq!(
        ctx.client.get_project(&pid).pending_amendment_id,
        Some(aid1)
    );

    assert_eq!(
        ctx.client.try_create_amendment(&pid, &changes, &None),
        Err(Ok(AdendaError::PendingAmendmentExists))
    );

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 600);
    ctx.client.claim_push_deposit(&pid, &aid1, &600);
    assert_eq!(ctx.client.get_project_allocated(&pid), 600);

    assert_eq!(
        ctx.client.try_cancel_amendment(&pid, &aid1, &stranger),
        Err(Ok(AdendaError::Unauthorized))
    );

    let refunded = ctx.client.cancel_amendment(&pid, &aid1, &ctx.funder);
    assert_eq!(refunded, 600);
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE
    );
    assert_eq!(ctx.client.get_project_allocated(&pid), 0);
    assert_eq!(ctx.client.get_project(&pid).pending_amendment_id, None);
    assert!(ctx.client.get_amendment(&pid, &aid1).executed);

    let aid2 = ctx.client.create_amendment(&pid, &changes, &None);
    assert_eq!(aid2, 2);
}

#[test]
fn cancel_project_refunds_pending_amendment_funds() {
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
        .add_node(&pid, &a, &4_000, &10, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 4_500);
    ctx.client.claim_node_deposit(&pid, &1, &4_000);

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5_000), None, None));
    let aid = ctx.client.create_amendment(&pid, &changes, &None);
    ctx.client.claim_push_deposit(&pid, &aid, &500);
    assert_eq!(ctx.client.get_project_allocated(&pid), 4_500);

    let refunded = ctx.client.cancel_project(&pid, &false);
    assert_eq!(refunded, 4_500);
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE
    );
    assert_eq!(ctx.client.get_project_allocated(&pid), 0);
    assert_eq!(ctx.client.get_project(&pid).pending_amendment_id, None);
    assert!(ctx.client.get_amendment(&pid, &aid).executed);
}

#[test]
fn genesis_locked_after_first_amendment() {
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
        .add_node(&pid, &a, &4_000, &10, &ids(&env, &[]), &None);

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5_000), None, None));
    ctx.client.create_amendment(&pid, &changes, &None);

    assert_eq!(
        ctx.client
            .try_add_node(&pid, &a, &1_000, &20, &ids(&env, &[]), &None),
        Err(Ok(AdendaError::GenesisLocked))
    );
}

#[test]
fn hashes_and_new_views_and_empty_preview() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let p_hash = Some(hash32(&env, 0x11));
    let n1_hash = Some(hash32(&env, 0x22));
    let n1_new_hash = Some(hash32(&env, 0x33));
    let a_hash = Some(hash32(&env, 0x44));

    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &p_hash,
    );
    assert_eq!(ctx.client.get_project(&pid).meta_hash, p_hash);

    let a = Address::generate(&env);
    let b = Address::generate(&env);
    ctx.client
        .add_node(&pid, &a, &4_000, &10, &ids(&env, &[]), &n1_hash);
    ctx.client
        .add_node(&pid, &b, &3_000, &25, &ids(&env, &[1]), &None);

    let v1 = ctx.client.get_version(&pid, &1);
    assert_eq!(v1.version, 1);
    assert_eq!(v1.budget, 7_000);
    assert_eq!(v1.max_deadline, 25);

    let node1 = ctx.client.get_node(&pid, &1);
    assert_eq!(node1.meta_hash, n1_hash);
    assert_eq!(node1.evidence_hash, None);

    let dash = ctx.client.get_dashboard(&pid);
    assert_eq!(dash.nodes.get(1).unwrap().dependencies, ids(&env, &[1]));

    let empty_changes: Vec<NodeChange> = Vec::new(&env);
    assert_eq!(
        ctx.client.try_preview_impact(&pid, &empty_changes),
        Err(Ok(AdendaError::InvalidChange))
    );

    let mut changes = Vec::new(&env);
    changes.push_back(NodeChange {
        target: Some(1),
        payee: None,
        amount: None,
        deadline: None,
        dependencies: None,
        meta_hash: n1_new_hash.clone(),
    });
    let aid = ctx.client.create_amendment(&pid, &changes, &a_hash);
    assert_eq!(ctx.client.get_amendment(&pid, &aid).meta_hash, a_hash);

    ctx.client.sign_amendment(&pid, &aid, &ctx.funder);
    ctx.client.sign_amendment(&pid, &aid, &a);
    assert!(ctx.client.sign_amendment(&pid, &aid, &b));

    assert_eq!(ctx.client.get_node(&pid, &1).meta_hash, n1_new_hash);
    let v2 = ctx.client.get_version(&pid, &2);
    assert_eq!(v2.version, 2);
    assert_eq!(v2.budget, 7_000);
    assert_eq!(v2.max_deadline, 25);
}

#[test]
fn release_batch_splits_micro_fee_to_treasury_and_clears_allocation() {
    let env = Env::default();
    let (_platform_admin, funder, treasury, client, token) = setup::init_with_fee(&env, 30);
    let admin = Address::generate(&env);
    let payee_a = Address::generate(&env);
    let payee_b = Address::generate(&env);

    let cfg = client.get_config();
    assert_eq!(cfg.treasury, treasury);
    assert_eq!(cfg.fee_bps, 30);

    let pid = client.create_project(&admin, &funder, &None, &PayoutMode::ByDeliverable, &None);
    client.add_node(&pid, &payee_a, &100_000, &10, &ids(&env, &[]), &None);
    client.add_node(&pid, &payee_b, &50_000, &20, &ids(&env, &[]), &None);

    push_usdc(&env, &token, &funder, &client.address, 150_000);
    client.claim_node_deposit(&pid, &1, &100_000);
    client.claim_node_deposit(&pid, &2, &50_000);
    client.approve_node(&pid, &1, &funder);
    client.approve_node(&pid, &2, &funder);

    client.release_batch(&pid, &ids(&env, &[1, 2]));

    assert_eq!(balance(&env, &token, &payee_a), 99_700);
    assert_eq!(balance(&env, &token, &payee_b), 49_850);
    assert_eq!(balance(&env, &token, &treasury), 450);
    assert_eq!(client.get_project_allocated(&pid), 0);
}

#[test]
fn all_or_nothing_blocks_partial_release_until_all_approved() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let payee_a = Address::generate(&env);
    let payee_b = Address::generate(&env);

    let pid = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &PayoutMode::AllOrNothing,
        &None,
    );
    assert_eq!(
        ctx.client.get_project(&pid).payout_mode,
        PayoutMode::AllOrNothing
    );

    ctx.client
        .add_node(&pid, &payee_a, &10_000, &10, &ids(&env, &[]), &None);
    ctx.client
        .add_node(&pid, &payee_b, &20_000, &20, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 30_000);
    ctx.client.claim_node_deposit(&pid, &1, &10_000);
    ctx.client.claim_node_deposit(&pid, &2, &20_000);

    ctx.client.approve_node(&pid, &1, &ctx.funder);
    assert_eq!(
        ctx.client.try_release_batch(&pid, &ids(&env, &[1])),
        Err(Ok(AdendaError::AllDeliverablesRequired))
    );

    ctx.client.approve_node(&pid, &2, &ctx.funder);
    ctx.client.release_batch(&pid, &ids(&env, &[1, 2]));

    assert_eq!(balance(&env, &ctx.token, &payee_a), 10_000);
    assert_eq!(balance(&env, &ctx.token, &payee_b), 20_000);
    assert_eq!(ctx.client.get_project_allocated(&pid), 0);
}

#[test]
#[should_panic(expected = "Error(Contract, #411)")]
fn constructor_rejects_fee_bps_above_max() {
    let env = Env::default();
    setup::init_with_fee(&env, 501);
}
