extern crate std;

use soroban_sdk::{Address, Env, Vec, testutils::Address as _};

use crate::error::AdendaError;
use crate::tests::setup::{self, ids, push_usdc, receipt};

#[test]
fn rejects_missing_dependency() {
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
    let res =
        ctx.client
            .try_add_project_deliverable(&pid, &payee, &1000, &10, &ids(&env, &[9]), &None);
    assert_eq!(res, Err(Ok(AdendaError::DependencyNotFound)));
}

#[test]
fn rejects_duplicate_dependency() {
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
    ctx.client
        .add_project_deliverable(&pid, &payee, &1000, &10, &ids(&env, &[]), &None);
    let res = ctx.client.try_add_project_deliverable(
        &pid,
        &payee,
        &1000,
        &20,
        &ids(&env, &[1, 1]),
        &None,
    );
    assert_eq!(res, Err(Ok(AdendaError::InvalidChange)));
}

#[test]
fn rejects_cycle_introduced_by_amendment() {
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
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, None, None, Some(ids(&env, &[3]))));
    let res = ctx
        .client
        .try_propose_scope_amendment(&pid, &changes, &None);
    assert_eq!(res, Err(Ok(AdendaError::CycleDetected)));
}

#[test]
fn rejects_mutual_intra_batch_cycle() {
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
        .add_project_deliverable(&pid, &b, &3000, &20, &ids(&env, &[]), &None);

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, None, None, Some(ids(&env, &[2]))));
    changes.push_back(setup::update(2, None, None, Some(ids(&env, &[1]))));
    let res = ctx
        .client
        .try_propose_scope_amendment(&pid, &changes, &None);
    assert_eq!(res, Err(Ok(AdendaError::CycleDetected)));
}

#[test]
fn approve_blocked_until_dependencies_approved() {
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

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 7000);
    ctx.client.credit_bell_deposit_receipt(
        &pid,
        &0,
        &receipt(&env, 1),
        &7000,
        &Vec::from_array(&env, [(1u64, 4000i128), (2, 3000)]),
    );

    let res = ctx
        .client
        .try_approve_deliverable_work(&pid, &2, &ctx.funder);
    assert_eq!(res, Err(Ok(AdendaError::DependencyNotApproved)));
    ctx.client.approve_deliverable_work(&pid, &1, &ctx.funder);
    ctx.client.approve_deliverable_work(&pid, &2, &ctx.funder);
}
