use soroban_sdk::{
    Address, Env, IntoVal, InvokeError,
    testutils::{Address as _, IssuerFlags, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
    vec,
};

use crate::core::types::{NodeStatus, PayoutMode};
use crate::tests::setup::{self, INITIAL_FUNDER_BALANCE, balance, ids, push_usdc};
use crate::{AdendaContract, AdendaContractClient};

#[test]
fn bel_03_solo_el_administrador_de_plataforma_puede_acreditar_la_adenda() {
    let entorno = Env::default();
    let contexto = setup::init(&entorno);
    let cliente = &contexto.client;
    let proyecto = cliente.create_project(&contexto.admin, &contexto.funder, &None, &PayoutMode::ByDeliverable, &None);
    let proveedor = Address::generate(&entorno);
    let nodo = cliente.add_node(&proyecto, &proveedor, &1_000, &10, &ids(&entorno, &[]), &None);
    let cambios = vec![&entorno, setup::update(nodo, Some(1_400), None, None)];
    let adenda = cliente.create_amendment(&proyecto, &cambios, &None);
    let monto = 100_i128;
    push_usdc(
        &entorno,
        &contexto.token,
        &contexto.funder,
        &contexto.contract_id,
        monto,
    );

    let estado_original = cliente.get_amendment(&proyecto, &adenda);
    let tablero_original = cliente.get_dashboard(&proyecto);
    let invocacion = MockAuthInvoke {
        contract: &contexto.contract_id,
        fn_name: "claim_push_deposit",
        args: (proyecto, adenda, monto).into_val(&entorno),
        sub_invokes: &[],
    };

    for cuenta in [&contexto.admin, &contexto.funder] {
        let resultado = cliente
            .mock_auths(&[MockAuth {
                address: cuenta,
                invoke: &invocacion,
            }])
            .try_claim_push_deposit(&proyecto, &adenda, &monto);
        assert_eq!(resultado, Err(Err(InvokeError::Abort)));
        assert_eq!(cliente.get_amendment(&proyecto, &adenda), estado_original);
        assert_eq!(cliente.get_dashboard(&proyecto), tablero_original);
    }

    let ejecutada = cliente
        .mock_auths(&[MockAuth {
            address: &contexto.platform_admin,
            invoke: &invocacion,
        }])
        .claim_push_deposit(&proyecto, &adenda, &monto);
    assert!(!ejecutada);
    assert_eq!(
        cliente.get_amendment(&proyecto, &adenda).funded_so_far,
        monto
    );
}

#[test]
fn bel_04_liquidar_un_proyecto_preserva_el_fondeo_del_otro() {
    let entorno = Env::default();
    let contexto = setup::init(&entorno);
    let cliente = &contexto.client;
    let token = &contexto.token;
    let financiador_b = Address::generate(&entorno);
    let proveedor_a = Address::generate(&entorno);
    let proveedor_b = Address::generate(&entorno);
    StellarAssetClient::new(&entorno, token).mint(&financiador_b, &900);

    let proyecto_a = cliente.create_project(&contexto.admin, &contexto.funder, &None, &PayoutMode::ByDeliverable, &None);
    let proyecto_b = cliente.create_project(&Address::generate(&entorno), &financiador_b, &None, &PayoutMode::ByDeliverable, &None);
    let sin_dependencias = ids(&entorno, &[]);
    let pago_a = cliente.add_node(&proyecto_a, &proveedor_a, &400, &10, &sin_dependencias, &None);
    let reembolso_a = cliente.add_node(&proyecto_a, &proveedor_a, &200, &10, &sin_dependencias, &None);
    let pago_b = cliente.add_node(&proyecto_b, &proveedor_b, &900, &10, &sin_dependencias, &None);

    push_usdc(&entorno, token, &financiador_b, &contexto.contract_id, 900);
    assert_eq!(
        cliente.claim_node_deposit(&proyecto_b, &pago_b, &900),
        NodeStatus::Funded
    );
    cliente.approve_node(&proyecto_b, &pago_b, &financiador_b);
    let tablero_b = cliente.get_dashboard(&proyecto_b);
    let estado_b = cliente.get_project(&proyecto_b);

    push_usdc(
        &entorno,
        token,
        &contexto.funder,
        &contexto.contract_id,
        600,
    );
    cliente.claim_node_deposit(&proyecto_a, &pago_a, &400);
    cliente.claim_node_deposit(&proyecto_a, &reembolso_a, &200);
    cliente.approve_node(&proyecto_a, &pago_a, &contexto.funder);
    cliente.release_batch(&proyecto_a, &ids(&entorno, &[pago_a]));
    assert_eq!(cliente.cancel_project(&proyecto_a, &false), 200);

    assert_eq!(cliente.get_project(&proyecto_b), estado_b);
    assert_eq!(cliente.get_dashboard(&proyecto_b), tablero_b);
    assert_eq!(balance(&entorno, token, &proveedor_a), 400);
    assert_eq!(balance(&entorno, token, &financiador_b), 0);
    assert_eq!(balance(&entorno, token, &contexto.contract_id), 900);

    cliente.release_batch(&proyecto_b, &ids(&entorno, &[pago_b]));
    assert_eq!(balance(&entorno, token, &proveedor_b), 900);
    assert_eq!(balance(&entorno, token, &contexto.contract_id), 0);
}

#[test]
fn atm_02_si_falla_el_segundo_pago_se_revierte_el_lote_completo() {
    let entorno = Env::default();
    let contexto = setup::init(&entorno);
    let activo = entorno.register_stellar_asset_contract_v2(Address::generate(&entorno));
    activo.issuer().set_flag(IssuerFlags::RevocableFlag);
    let token = activo.address();
    let administrador_activo = StellarAssetClient::new(&entorno, &token);
    administrador_activo.mint(&contexto.funder, &1_000);
    let contrato = entorno.register(AdendaContract, (&contexto.platform_admin, &token, &contexto.treasury, &0u32));
    let cliente = AdendaContractClient::new(&entorno, &contrato);

    let proyecto = cliente.create_project(&contexto.admin, &contexto.funder, &None, &PayoutMode::ByDeliverable, &None);
    let primero = Address::generate(&entorno);
    let segundo = Address::generate(&entorno);
    let sin_dependencias = ids(&entorno, &[]);
    let nodo_primero = cliente.add_node(&proyecto, &primero, &400, &10, &sin_dependencias, &None);
    let nodo_segundo = cliente.add_node(&proyecto, &segundo, &600, &10, &sin_dependencias, &None);
    push_usdc(&entorno, &token, &contexto.funder, &contrato, 1_000);
    cliente.claim_node_deposit(&proyecto, &nodo_primero, &400);
    cliente.claim_node_deposit(&proyecto, &nodo_segundo, &600);
    cliente.approve_node(&proyecto, &nodo_primero, &contexto.funder);
    cliente.approve_node(&proyecto, &nodo_segundo, &contexto.funder);
    let tablero_antes = cliente.get_dashboard(&proyecto);

    administrador_activo.set_authorized(&segundo, &false);
    assert!(administrador_activo.authorized(&primero));
    assert!(!administrador_activo.authorized(&segundo));
    let lote = ids(&entorno, &[nodo_primero, nodo_segundo]);
    assert!(cliente.try_release_batch(&proyecto, &lote).is_err());
    assert_eq!(cliente.get_dashboard(&proyecto), tablero_antes);
    assert_eq!(balance(&entorno, &token, &primero), 0);
    assert_eq!(balance(&entorno, &token, &segundo), 0);
    assert_eq!(balance(&entorno, &token, &contrato), 1_000);

    administrador_activo.set_authorized(&segundo, &true);
    cliente.release_batch(&proyecto, &lote);
    assert_eq!(balance(&entorno, &token, &primero), 400);
    assert_eq!(balance(&entorno, &token, &segundo), 600);
    assert_eq!(balance(&entorno, &token, &contrato), 0);
}

#[test]
#[ignore = "FIN-01: la cancelación todavía no devuelve el saldo de adendas pendientes"]
fn fin_01_cancelar_devuelve_el_fondeo_de_la_adenda_pendiente() {
    let entorno = Env::default();
    let contexto = setup::init(&entorno);
    let cliente = &contexto.client;
    let token = &contexto.token;
    let proyecto = cliente.create_project(&contexto.admin, &contexto.funder, &None, &PayoutMode::ByDeliverable, &None);
    let proveedor = Address::generate(&entorno);
    let nodo = cliente.add_node(&proyecto, &proveedor, &1_000, &10, &ids(&entorno, &[]), &None);
    push_usdc(
        &entorno,
        token,
        &contexto.funder,
        &contexto.contract_id,
        1_200,
    );
    cliente.claim_node_deposit(&proyecto, &nodo, &1_000);
    let cambios = vec![&entorno, setup::update(nodo, Some(1_400), None, None)];
    let adenda = cliente.create_amendment(&proyecto, &cambios, &None);
    assert!(!cliente.claim_push_deposit(&proyecto, &adenda, &200));
    assert_eq!(cliente.get_amendment(&proyecto, &adenda).funded_so_far, 200);
    assert_eq!(balance(&entorno, token, &contexto.contract_id), 1_200);

    let reembolso = cliente.cancel_project(&proyecto, &false);

    let saldo_financiador = balance(&entorno, token, &contexto.funder);
    let saldo_boveda = balance(&entorno, token, &contexto.contract_id);
    assert_eq!(
        (reembolso, saldo_financiador, saldo_boveda),
        (1_200, INITIAL_FUNDER_BALANCE, 0),
        "FIN-01: reembolso, saldo del financiador y saldo de la bóveda"
    );
}
