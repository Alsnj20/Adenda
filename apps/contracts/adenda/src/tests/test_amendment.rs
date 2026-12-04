extern crate std;

use soroban_sdk::{Address, Env, Vec, testutils::Address as _};

use crate::error::AdendaError;
use crate::tests::setup::{
    self, INITIAL_FUNDER_BALANCE, alloc, balance, ids, no_alloc, push_usdc, receipt,
};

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
    let c = Address::generate(&env);
    ctx.client
        .add_project_deliverable(&pid, &a, &4000, &10, &ids(&env, &[]), &None);
    ctx.client
        .add_project_deliverable(&pid, &b, &3000, &20, &ids(&env, &[1]), &None);
    ctx.client
        .add_project_deliverable(&pid, &c, &3000, &30, &ids(&env, &[2]), &None);
    let aid = ctx
        .client
        .propose_scope_amendment(&pid, &v2_changes(&env), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 2000);
    assert!(!ctx.client.credit_bell_deposit_receipt(
        &pid,
        &aid,
        &receipt(&env, 1),
        &2000,
        &no_alloc(&env),
    ));
    assert!(!ctx.client.sign_scope_amendment(&pid, &aid, &ctx.funder));
    assert!(!ctx.client.sign_scope_amendment(&pid, &aid, &a));
    assert!(!ctx.client.sign_scope_amendment(&pid, &aid, &b));

    let dash = ctx.client.get_project_dashboard(&pid);
    assert_eq!(dash.version, 1);
    assert_eq!(dash.budget, 10_000);
    assert_eq!(dash.project_allocated, 2_000);
    assert_eq!(dash.vault_balance, 2_000);
    assert_eq!(dash.unallocated_vault, 0);

    assert!(ctx.client.sign_scope_amendment(&pid, &aid, &c));
    let dash = ctx.client.get_project_dashboard(&pid);
    assert_eq!(dash.version, 2);
    assert_eq!(dash.budget, 12_000);
    assert_eq!(dash.coverage_bps, 1666);
    assert_eq!(dash.vault_balance, 2_000);
    assert_eq!(dash.unallocated_vault, 0);
}

#[test]
fn stays_on_v1_until_fully_funded() {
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
    let c = Address::generate(&env);
    ctx.client
        .add_project_deliverable(&pid, &a, &4000, &10, &ids(&env, &[]), &None);
    ctx.client
        .add_project_deliverable(&pid, &b, &3000, &20, &ids(&env, &[1]), &None);
    ctx.client
        .add_project_deliverable(&pid, &c, &3000, &30, &ids(&env, &[2]), &None);
    let aid = ctx
        .client
        .propose_scope_amendment(&pid, &v2_changes(&env), &None);

    ctx.client.sign_scope_amendment(&pid, &aid, &ctx.funder);
    ctx.client.sign_scope_amendment(&pid, &aid, &a);
    ctx.client.sign_scope_amendment(&pid, &aid, &b);
    ctx.client.sign_scope_amendment(&pid, &aid, &c);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 1500);
    assert!(!ctx.client.credit_bell_deposit_receipt(
        &pid,
        &aid,
        &receipt(&env, 1),
        &1500,
        &no_alloc(&env),
    ));

    let dash = ctx.client.get_project_dashboard(&pid);
    assert_eq!(dash.version, 1);
    assert_eq!(dash.budget, 10_000);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 500);
    assert!(ctx.client.credit_bell_deposit_receipt(
        &pid,
        &aid,
        &receipt(&env, 2),
        &500,
        &no_alloc(&env),
    ));
    let dash = ctx.client.get_project_dashboard(&pid);
    assert_eq!(dash.version, 2);
    assert_eq!(dash.budget, 12_000);
}

#[test]
fn unaffected_payee_is_not_a_signer() {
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
    let solo = Address::generate(&env);
    ctx.client
        .add_project_deliverable(&pid, &a, &4000, &10, &ids(&env, &[]), &None);
    ctx.client
        .add_project_deliverable(&pid, &solo, &1500, &10, &ids(&env, &[]), &None);
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    let aid = ctx.client.propose_scope_amendment(&pid, &changes, &None);
    let res = ctx.client.try_sign_scope_amendment(&pid, &aid, &solo);
    assert_eq!(res, Err(Ok(AdendaError::NotRequiredSigner)));
}

#[test]
fn double_sign_and_late_claim_rejected() {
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
        .add_project_deliverable(&pid, &a, &4000, &10, &ids(&env, &[]), &None);
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    let aid = ctx.client.propose_scope_amendment(&pid, &changes, &None);
    ctx.client.sign_scope_amendment(&pid, &aid, &ctx.funder);
    let res = ctx.client.try_sign_scope_amendment(&pid, &aid, &ctx.funder);
    assert_eq!(res, Err(Ok(AdendaError::AlreadySigned)));
    ctx.client.sign_scope_amendment(&pid, &aid, &a);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 1001);
    assert!(ctx.client.credit_bell_deposit_receipt(
        &pid,
        &aid,
        &receipt(&env, 1),
        &1000,
        &no_alloc(&env),
    ));
    let res = ctx.client.try_credit_bell_deposit_receipt(
        &pid,
        &aid,
        &receipt(&env, 2),
        &1,
        &no_alloc(&env),
    );
    assert_eq!(res, Err(Ok(AdendaError::AlreadyExecuted)));
}

#[test]
fn preview_matches_execution_math_and_is_pure() {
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
    let c = Address::generate(&env);
    ctx.client
        .add_project_deliverable(&pid, &a, &4000, &10, &ids(&env, &[]), &None);
    ctx.client
        .add_project_deliverable(&pid, &b, &3000, &20, &ids(&env, &[1]), &None);
    ctx.client
        .add_project_deliverable(&pid, &c, &3000, &30, &ids(&env, &[2]), &None);

    let proj_before = ctx.client.get_project_details(&pid);
    let dash_before = ctx.client.get_project_dashboard(&pid);

    let rep = ctx.client.preview_amendment_impact(&pid, &v2_changes(&env));
    assert_eq!(rep.budget_before, 10_000);
    assert_eq!(rep.budget_after, 12_000);
    assert_eq!(rep.delta, 2_000);
    assert_eq!(rep.required_funding, 2_000);
    assert_eq!(rep.max_deadline_before, 30);
    assert_eq!(rep.max_deadline_after, 44);
    assert_eq!(rep.affected.len(), 3);

    assert_eq!(ctx.client.get_project_details(&pid), proj_before);
    assert_eq!(ctx.client.get_project_dashboard(&pid), dash_before);
}

#[test]
fn downward_amendment_refunds_excess_to_funder() {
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
        .add_project_deliverable(&pid, &a, &4000, &10, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 4000);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &4000,
        &alloc(&env, 1, 4000),
    );
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 4000);
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE - 4000
    );

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(2500), None, None));
    let aid = ctx.client.propose_scope_amendment(&pid, &changes, &None);
    assert!(!ctx.client.sign_scope_amendment(&pid, &aid, &ctx.funder));
    assert!(ctx.client.sign_scope_amendment(&pid, &aid, &a));

    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 2500);
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE - 2500
    );
    let dash = ctx.client.get_project_dashboard(&pid);
    assert_eq!(dash.budget, 2500);
    assert_eq!(dash.funded, 2500);
    assert_eq!(dash.project_allocated, 2500);
    assert_eq!(dash.vault_balance, 2500);
    assert_eq!(dash.unallocated_vault, 0);
}

#[test]
fn get_project_and_get_amendment_views() {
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
        .add_project_deliverable(&pid, &a, &4000, &10, &ids(&env, &[]), &None);

    let proj = ctx.client.get_project_details(&pid);
    assert_eq!(proj.id, pid);
    assert_eq!(proj.admin, ctx.admin);
    assert_eq!(proj.funder, ctx.funder);
    assert_eq!(proj.token, ctx.token);
    assert_eq!(proj.version, 1);
    assert_eq!(proj.node_count, 1);
    assert_eq!(proj.amendment_count, 0);
    assert_eq!(proj.pending_amendment_id, None);
    assert!(!proj.cancelled);

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    let aid = ctx.client.propose_scope_amendment(&pid, &changes, &None);

    let amend = ctx.client.get_amendment_details(&pid, &aid);
    assert_eq!(amend.id, aid);
    assert_eq!(amend.project_id, pid);
    assert_eq!(amend.base_version, 1);
    assert_eq!(amend.required_funding, 1000);
    assert_eq!(amend.funded_so_far, 0);
    assert!(!amend.executed);
    assert_eq!(amend.required_signers.len(), 2);
}
