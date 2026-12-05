use soroban_sdk::{Address, Env, Map, Vec, testutils::Address as _, vec};

use crate::core::propagation::{collect_affected, required_signers};
use crate::core::types::{Node, NodeStatus};
use crate::error::AdendaError;

fn agregar_nodo(
    nodos: &mut Map<u64, Node>,
    entorno: &Env,
    id: u64,
    proveedor: &Address,
    dependencias: &[u64],
) {
    nodos.set(
        id,
        Node {
            id,
            payee: proveedor.clone(),
            amount: 100,
            funded_amount: 0,
            deadline: 1_000,
            dependencies: Vec::from_slice(entorno, dependencias),
            status: NodeStatus::Draft,
            delivered_at: 0,
            meta_hash: None,
            evidence_hash: None,
        },
    );
}

#[test]
fn incluye_una_sola_vez_al_descendiente_comun_de_un_diamante() {
    let entorno = Env::default();
    let proveedor = Address::generate(&entorno);
    let mut nodos = Map::new(&entorno);
    agregar_nodo(&mut nodos, &entorno, 8, &proveedor, &[]);
    agregar_nodo(&mut nodos, &entorno, 7, &proveedor, &[8]);
    agregar_nodo(&mut nodos, &entorno, 6, &proveedor, &[7]);
    agregar_nodo(&mut nodos, &entorno, 4, &proveedor, &[7]);
    agregar_nodo(&mut nodos, &entorno, 2, &proveedor, &[8]);
    agregar_nodo(&mut nodos, &entorno, 1, &proveedor, &[4, 6]);

    // Los IDs descendentes obligan a recorrer el grafo mas de una vez.
    let afectados = collect_affected(&entorno, &nodos, &vec![&entorno, 7, 7]);

    assert_eq!(afectados.len(), 4);
    for id in [7, 6, 4, 1] {
        assert!(afectados.contains(id), "Falta el nodo afectado {id}");
    }
}

#[test]
fn combina_cascadas_solapadas_e_independientes_en_cualquier_orden() {
    let entorno = Env::default();
    let proveedor = Address::generate(&entorno);
    let mut nodos = Map::new(&entorno);
    agregar_nodo(&mut nodos, &entorno, 7, &proveedor, &[]);
    agregar_nodo(&mut nodos, &entorno, 6, &proveedor, &[]);
    agregar_nodo(&mut nodos, &entorno, 5, &proveedor, &[]);
    agregar_nodo(&mut nodos, &entorno, 4, &proveedor, &[7]);
    agregar_nodo(&mut nodos, &entorno, 3, &proveedor, &[6]);
    agregar_nodo(&mut nodos, &entorno, 2, &proveedor, &[5]);
    agregar_nodo(&mut nodos, &entorno, 1, &proveedor, &[3, 4]);

    for semillas in [
        [4, 5, 6],
        [4, 6, 5],
        [5, 4, 6],
        [5, 6, 4],
        [6, 4, 5],
        [6, 5, 4],
    ] {
        let afectados = collect_affected(&entorno, &nodos, &Vec::from_slice(&entorno, &semillas));

        assert_eq!(afectados.len(), 6);
        for id in [1, 2, 3, 4, 5, 6] {
            assert!(afectados.contains(id), "Falta el nodo afectado {id}");
        }
    }
}

#[test]
fn exige_una_firma_por_cuenta_aunque_tenga_varios_roles_o_entregables() {
    let entorno = Env::default();
    let financiador = Address::generate(&entorno);
    let proveedor_repetido = Address::generate(&entorno);
    let proveedor_indirecto = Address::generate(&entorno);
    let proveedor_ajeno = Address::generate(&entorno);
    let mut nodos = Map::new(&entorno);
    agregar_nodo(&mut nodos, &entorno, 1, &proveedor_ajeno, &[]);
    agregar_nodo(&mut nodos, &entorno, 2, &financiador, &[1]);
    agregar_nodo(&mut nodos, &entorno, 3, &proveedor_repetido, &[2]);
    agregar_nodo(&mut nodos, &entorno, 4, &proveedor_repetido, &[2]);
    agregar_nodo(&mut nodos, &entorno, 5, &proveedor_indirecto, &[3, 4]);

    let afectados = collect_affected(&entorno, &nodos, &vec![&entorno, 2]);
    let firmantes = required_signers(&entorno, &financiador, &nodos, &afectados).unwrap();

    assert_eq!(firmantes.len(), 3);
    for cuenta in [financiador, proveedor_repetido, proveedor_indirecto] {
        assert!(firmantes.contains(cuenta), "Falta un firmante requerido");
    }
}

#[test]
fn rechaza_calcular_firmantes_si_un_nodo_afectado_no_existe() {
    let entorno = Env::default();
    let financiador = Address::generate(&entorno);
    let mut nodos = Map::new(&entorno);
    agregar_nodo(&mut nodos, &entorno, 1, &financiador, &[]);
    let afectados = vec![&entorno, 1, 99];

    let resultado = required_signers(&entorno, &financiador, &nodos, &afectados);

    assert_eq!(resultado, Err(AdendaError::NodeNotFound));
}
