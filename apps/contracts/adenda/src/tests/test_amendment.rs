extern crate std;

use soroban_sdk::{Address, Env, Vec, testutils::Address as _};

use crate::error::AdendaError;
use crate::tests::setup::{self, INITIAL_FUNDER_BALANCE, balance, ids, push_usdc};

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
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &ctx.token);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    let c = Address::generate(&env);
    ctx.client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    ctx.client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));
    ctx.client.add_node(&pid, &c, &3000, &30, &ids(&env, &[2]));
    let aid = ctx.client.create_amendment(&pid, &v2_changes(&env));

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 2000);
    assert_eq!(ctx.client.claim_push_deposit(&pid, &aid, &2000), false);
    assert_eq!(ctx.client.sign_amendment(&pid, &aid, &ctx.funder), false);
    assert_eq!(ctx.client.sign_amendment(&pid, &aid, &a), false);
    assert_eq!(ctx.client.sign_amendment(&pid, &aid, &b), false);

    let dash = ctx.client.get_dashboard(&pid);
    assert_eq!(dash.version, 1);
    assert_eq!(dash.budget, 10_000);
    assert_eq!(dash.vault_balance, 2_000);
    assert_eq!(dash.unallocated_vault, 0);

    assert_eq!(ctx.client.sign_amendment(&pid, &aid, &c), true);
    let dash = ctx.client.get_dashboard(&pid);
    assert_eq!(dash.version, 2);
    assert_eq!(dash.budget, 12_000);
    // Only the +2000 delta is funded; the v1 base nodes were not claimed yet.
    assert_eq!(dash.coverage_bps, 1666);
    assert_eq!(dash.vault_balance, 2_000);
    assert_eq!(dash.unallocated_vault, 0);
}

#[test]
fn stays_on_v1_until_fully_funded() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &ctx.token);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    let c = Address::generate(&env);
    ctx.client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    ctx.client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));
    ctx.client.add_node(&pid, &c, &3000, &30, &ids(&env, &[2]));
    let aid = ctx.client.create_amendment(&pid, &v2_changes(&env));

    ctx.client.sign_amendment(&pid, &aid, &ctx.funder);
    ctx.client.sign_amendment(&pid, &aid, &a);
    ctx.client.sign_amendment(&pid, &aid, &b);
    ctx.client.sign_amendment(&pid, &aid, &c);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 1500);
    assert_eq!(ctx.client.claim_push_deposit(&pid, &aid, &1500), false);

    let dash = ctx.client.get_dashboard(&pid);
    assert_eq!(dash.version, 1);
    assert_eq!(dash.budget, 10_000);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 500);
    assert_eq!(ctx.client.claim_push_deposit(&pid, &aid, &500), true);
    let dash = ctx.client.get_dashboard(&pid);
    assert_eq!(dash.version, 2);
    assert_eq!(dash.budget, 12_000);
}

#[test]
fn unaffected_payee_is_not_a_signer() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &ctx.token);
    let a = Address::generate(&env);
    let solo = Address::generate(&env);
    ctx.client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    ctx.client.add_node(&pid, &solo, &1500, &10, &ids(&env, &[]));
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    let aid = ctx.client.create_amendment(&pid, &changes);
    let res = ctx.client.try_sign_amendment(&pid, &aid, &solo);
    assert_eq!(res, Err(Ok(AdendaError::NotRequiredSigner)));
}

#[test]
fn double_sign_and_late_claim_rejected() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &ctx.token);
    let a = Address::generate(&env);
    ctx.client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    let aid = ctx.client.create_amendment(&pid, &changes);
    ctx.client.sign_amendment(&pid, &aid, &ctx.funder);
    let res = ctx.client.try_sign_amendment(&pid, &aid, &ctx.funder);
    assert_eq!(res, Err(Ok(AdendaError::AlreadySigned)));
    ctx.client.sign_amendment(&pid, &aid, &a);

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 1001);
    assert_eq!(ctx.client.claim_push_deposit(&pid, &aid, &1000), true);
    let res = ctx.client.try_claim_push_deposit(&pid, &aid, &1);
    assert_eq!(res, Err(Ok(AdendaError::AlreadyExecuted)));
}

#[test]
fn preview_matches_execution_math_and_is_pure() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &ctx.token);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    let c = Address::generate(&env);
    ctx.client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));
    ctx.client.add_node(&pid, &b, &3000, &20, &ids(&env, &[1]));
    ctx.client.add_node(&pid, &c, &3000, &30, &ids(&env, &[2]));

    let proj_before = ctx.client.get_project(&pid);
    let dash_before = ctx.client.get_dashboard(&pid);

    let rep = ctx.client.preview_impact(&pid, &v2_changes(&env));
    assert_eq!(rep.budget_before, 10_000);
    assert_eq!(rep.budget_after, 12_000);
    assert_eq!(rep.delta, 2_000);
    assert_eq!(rep.required_funding, 2_000);
    assert_eq!(rep.max_deadline_before, 30);
    assert_eq!(rep.max_deadline_after, 44);
    assert_eq!(rep.affected.len(), 3);

    // Read-only purity: project & dashboard state unchanged.
    assert_eq!(ctx.client.get_project(&pid), proj_before);
    assert_eq!(ctx.client.get_dashboard(&pid), dash_before);
}

#[test]
fn downward_amendment_refunds_excess_to_funder() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &ctx.token);
    let a = Address::generate(&env);
    ctx.client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));

    push_usdc(&env, &ctx.token, &ctx.funder, &ctx.contract_id, 4000);
    ctx.client.claim_node_deposit(&pid, &1, &4000);
    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 4000);
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE - 4000
    );

    // Reduce node 1 from 4000 to 2500 -> 1500 excess refunded to funder on execution.
    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(2500), None, None));
    let aid = ctx.client.create_amendment(&pid, &changes);
    assert_eq!(ctx.client.sign_amendment(&pid, &aid, &ctx.funder), false);
    assert_eq!(ctx.client.sign_amendment(&pid, &aid, &a), true);

    assert_eq!(balance(&env, &ctx.token, &ctx.contract_id), 2500);
    assert_eq!(
        balance(&env, &ctx.token, &ctx.funder),
        INITIAL_FUNDER_BALANCE - 2500
    );
    let dash = ctx.client.get_dashboard(&pid);
    assert_eq!(dash.budget, 2500);
    assert_eq!(dash.funded, 2500);
    assert_eq!(dash.vault_balance, 2500);
    assert_eq!(dash.unallocated_vault, 0);
}

#[test]
fn get_project_and_get_amendment_views() {
    let env = Env::default();
    let ctx = setup::init(&env);
    let pid = ctx.client.create_project(&ctx.admin, &ctx.funder, &ctx.token);
    let a = Address::generate(&env);
    ctx.client.add_node(&pid, &a, &4000, &10, &ids(&env, &[]));

    let proj = ctx.client.get_project(&pid);
    assert_eq!(proj.id, pid);
    assert_eq!(proj.admin, ctx.admin);
    assert_eq!(proj.funder, ctx.funder);
    assert_eq!(proj.token, ctx.token);
    assert_eq!(proj.version, 1);
    assert_eq!(proj.node_count, 1);
    assert_eq!(proj.amendment_count, 0);
    assert_eq!(proj.cancelled, false);

    let mut changes = Vec::new(&env);
    changes.push_back(setup::update(1, Some(5000), None, None));
    let aid = ctx.client.create_amendment(&pid, &changes);

    let amend = ctx.client.get_amendment(&pid, &aid);
    assert_eq!(amend.id, aid);
    assert_eq!(amend.project_id, pid);
    assert_eq!(amend.required_funding, 1000);
    assert_eq!(amend.funded_so_far, 0);
    assert_eq!(amend.executed, false);
    assert_eq!(amend.required_signers.len(), 2);
}
