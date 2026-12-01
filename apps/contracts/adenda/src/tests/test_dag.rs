extern crate std;

use soroban_sdk::{Address, Env, Vec, testutils::Address as _};

use crate::error::AdendaError;
use crate::tests::setup::{self, ids, push_usdc};

#[test]
fn rejects_missing_dependency() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &None);
    let payee = Address::generate(&env);
    let res = ctx
        .client
        .try_add_node(&pid, &payee, &1000, &10, &ids(&env, &[9]));
    assert_eq!(res, Err(Ok(AdendaError::DependencyNotFound)));
}

#[test]
fn rejects_cycle_introduced_by_amendment() {
    // 1 <- 2 <- 3, then the amendment makes 1 depend on 3.
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &None);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    let c = Address::generate(&env);
    ctx.client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    ctx.client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));
    ctx.client.add_node(&pid, &c, &3000, &30, &ids(&env, &[2]));
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, None, None, Some(ids(&env, &[3]))));
    let res = ctx.client.try_create_amendment(&pid, &changes);
    assert_eq!(res, Err(Ok(AdendaError::CycleDetected)));
}

#[test]
fn rejects_mutual_intra_batch_cycle() {
    // Node 1 and Node 2 are independent; one amendment tries to make 1->2 AND 2->1.
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &None);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    ctx.client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    ctx.client.add_node(&pid, &b, &3000, &20, &ids(&env, &[]));

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, None, None, Some(ids(&env, &[2]))));
    changes.push_back(setup::update(2, None, None, Some(ids(&env, &[1]))));
    let res = ctx.client.try_create_amendment(&pid, &changes);
    assert_eq!(res, Err(Ok(AdendaError::CycleDetected)));
}

#[test]
fn approve_blocked_until_dependencies_approved() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &None);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    ctx.client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    ctx.client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 7000);
    ctx.client.claim_node_deposit(&pid, &1, &4000);
    ctx.client.claim_node_deposit(&pid, &2, &3000);

    let res = ctx.client.try_approve_node(&pid, &2, &ctx.funder);
    assert_eq!(res, Err(Ok(AdendaError::DependencyNotApproved)));
    ctx.client.approve_node(&pid, &1, &ctx.funder);
    ctx.client.approve_node(&pid, &2, &ctx.funder);
}
