extern crate std;

use soroban_sdk::{
    Address, Env, IntoVal, Symbol, Vec,
    testutils::{Address as _, AuthorizedFunction, AuthorizedInvocation, MockAuth, MockAuthInvoke},
};

use crate::core::types::{ContractConfig, NodeStatus};
use crate::error::AdendaError;
use crate::tests::setup::{
    self, INITIAL_FUNDER_BALANCE, alloc, balance, ids, no_alloc, push_usdc, receipt,
};

#[test]
fn config_and_project_count_views() {
    let env = Env::default();
    let ctx = setup::init(&env);

    assert_eq!(
        ctx.client.get_contract_config(),
        ContractConfig {
            platform_admin: ctx.platform_admin.clone(),
            usdc: ctx.token.clone(),
            treasury: ctx.treasury.clone(),
            fee_bps: 0,
        }
    );
    assert_eq!(ctx.client.get_project_count(), 0);

    let arbiter = Address::generate(&env);
    let pid1 = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &Some(arbiter.clone()),
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    assert_eq!(pid1, 1);
    assert_eq!(ctx.client.get_project_count(), 1);

    let proj1 = ctx.client.get_project_details(&pid1);
    assert_eq!(proj1.token, ctx.token);
    assert_eq!(proj1.arbiter, Some(arbiter));

    let pid2 = ctx.client.create_project(
        &ctx.admin,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    assert_eq!(pid2, 2);
    assert_eq!(ctx.client.get_project_count(), 2);
    assert_eq!(ctx.client.get_project_details(&pid2).arbiter, None);
}

#[test]
fn rejects_arbiter_conflict_with_admin_or_funder() {
    let env = Env::default();
    let ctx = setup::init(&env);
    assert_eq!(
        ctx.client.try_create_project(
            &ctx.admin,
            &ctx.funder,
            &Some(ctx.admin.clone()),
            &crate::core::types::PayoutMode::ByDeliverable,
            &None,
        ),
        Err(Ok(AdendaError::InvalidChange))
    );
    assert_eq!(
        ctx.client.try_create_project(
            &ctx.admin,
            &ctx.funder,
            &Some(ctx.funder.clone()),
            &crate::core::types::PayoutMode::ByDeliverable,
            &None,
        ),
        Err(Ok(AdendaError::InvalidChange))
    );
}

#[test]
fn approve_node_role_separation_funder_and_arbiter_only() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pm = Address::generate(&env);
    let funder = ctx.funder.clone();
    let arbiter = Address::generate(&env);
    let payee = Address::generate(&env);
    let stranger = Address::generate(&env);

    let pid = ctx.client.create_project(
        &pm,
        &funder,
        &Some(arbiter.clone()),
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    ctx.client
        .add_project_deliverable(&pid, &payee, &1000, &10, &ids(&env, &[]), &None);
    ctx.client
        .add_project_deliverable(&pid, &payee, &2000, &20, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &funder, &ctx.contract_id, 3000);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &3000,
        &Vec::from_array(&env, [(1u64, 1000i128), (2, 2000)]),
    );

    assert_eq!(
        ctx.client.try_approve_deliverable_work(&pid, &1, &pm),
        Err(Ok(AdendaError::Unauthorized))
    );
    assert_eq!(
        ctx.client.try_approve_deliverable_work(&pid, &1, &payee),
        Err(Ok(AdendaError::Unauthorized))
    );
    assert_eq!(
        ctx.client.try_approve_deliverable_work(&pid, &1, &stranger),
        Err(Ok(AdendaError::Unauthorized))
    );

    ctx.client.approve_deliverable_work(&pid, &1, &funder);
    assert_eq!(
        ctx.client
            .get_project_dashboard(&pid)
            .nodes
            .get(0)
            .unwrap()
            .status,
        NodeStatus::Approved
    );

    ctx.client.approve_deliverable_work(&pid, &2, &arbiter);
    assert_eq!(
        ctx.client
            .get_project_dashboard(&pid)
            .nodes
            .get(1)
            .unwrap()
            .status,
        NodeStatus::Approved
    );
}

#[test]
fn claim_deposits_require_platform_admin_not_project_admin() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pm = Address::generate(&env);
    let payee = Address::generate(&env);

    let pid = ctx.client.create_project(
        &pm,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    ctx.client
        .add_project_deliverable(&pid, &payee, &1000, &10, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 2000);

    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &1000,
        &alloc(&env, 1, 1000),
    );
    let auths = env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, ctx.platform_admin);

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(2000), None, None));
    let aid = ctx.client.propose_scope_amendment(&pid, &changes, &None);

    ctx.client
        .credit_bell_deposit_receipt(&pid, &aid, &receipt(&env, 2), &1000, &no_alloc(&env));
    let auths = env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, ctx.platform_admin);
}

#[test]
fn release_batch_is_permissionless_once_approved() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pm = Address::generate(&env);
    let payee = Address::generate(&env);

    let pid = ctx.client.create_project(
        &pm,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    ctx.client
        .add_project_deliverable(&pid, &payee, &2500, &10, &ids(&env, &[]), &None);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 2500);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &2500,
        &alloc(&env, 1, 2500),
    );
    ctx.client.approve_deliverable_work(&pid, &1, &ctx.funder);

    env.set_auths(&[]);
    ctx.client.release_approved_payments(&pid, &ids(&env, &[1]));
    assert!(env.auths().is_empty());

    assert_eq!(balance(&env, &ctx.token, &payee), 2500);
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 0);
}

#[test]
fn cancel_project_requires_2_of_2_when_not_by_arbiter() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pm = Address::generate(&env);
    let payee = Address::generate(&env);

    let pid = ctx.client.create_project(
        &pm,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    ctx.client
        .add_project_deliverable(&pid, &payee, &1000, &10, &ids(&env, &[]), &None);
    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 1000);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &1000,
        &alloc(&env, 1, 1000),
    );

    let refunded = ctx.client.cancel_project_and_settle(&pid, &false);
    assert_eq!(refunded, 1000);

    let auths = env.auths();
    assert_eq!(auths.len(), 2);
    assert_eq!(auths[0].0, pm);
    assert_eq!(auths[1].0, ctx.funder);
    assert_eq!(
        auths[0].1,
        AuthorizedInvocation {
            function: AuthorizedFunction::Contract((
                ctx.contract_id.clone(),
                Symbol::new(&env, "cancel_project_and_settle"),
                (pid, false).into_val(&env),
            )),
            sub_invocations: std::vec![],
        }
    );
}

#[test]
#[should_panic]
fn cancel_project_2_of_2_fails_with_only_pm_auth() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pm = Address::generate(&env);

    let pid = ctx.client.create_project(
        &pm,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );

    env.mock_auths(&[MockAuth {
        address: &pm,
        invoke: &MockAuthInvoke {
            contract: &ctx.contract_id,
            fn_name: "cancel_project_and_settle",
            args: (pid, false).into_val(&env),
            sub_invokes: &[],
        },
    }]);
    ctx.client.cancel_project_and_settle(&pid, &false);
}

#[test]
fn cancel_project_by_arbiter_works_and_fails_when_none() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pm = Address::generate(&env);
    let arbiter = Address::generate(&env);
    let payee = Address::generate(&env);

    let pid_no_arb = ctx.client.create_project(
        &pm,
        &ctx.funder,
        &None,
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    assert_eq!(
        ctx.client.try_cancel_project_and_settle(&pid_no_arb, &true),
        Err(Ok(AdendaError::Unauthorized))
    );

    let pid = ctx.client.create_project(
        &pm,
        &ctx.funder,
        &Some(arbiter.clone()),
        &crate::core::types::PayoutMode::ByDeliverable,
        &None,
    );
    ctx.client
        .add_project_deliverable(&pid, &payee, &1500, &10, &ids(&env, &[]), &None);
    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 1500);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &1500,
        &alloc(&env, 1, 1500),
    );

    let refunded = ctx.client.cancel_project_and_settle(&pid, &true);
    assert_eq!(refunded, 1500);
    let auths = env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, arbiter);
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE
    );
}
