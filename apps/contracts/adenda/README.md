# adenda (contrato Soroban)

Adendas multiparte versionadas sobre un DAG de obligaciones de pago.
Stack: **Soroban SDK 30 / Protocolo 30** (habilita CAP-84 `MuxedAddress` para Bell),
`#![no_std]`, target `wasm32v1-none`.

## Por qué está excluido del workspace

El plugin scaffold embebe toolchain stellar 28.1.0 y compila **todos** los
miembros del workspace Cargo; el build-script del SDK 30 rechaza toolchains
< 30 (`requires stellar-cli v30.0.0+`). Por eso `adenda` vive en `contracts/`
pero está **excluido** del workspace (`exclude = ["contracts/adenda"]`, con
lockfile y `target/` propios) y se compila/despliega con el CLI 30 directo,
no vía `stellar scaffold build`. Los contratos ejemplo siguen en SDK 28 +
scaffold (`stellar-tokens 0.8` pinea SDK ^28).

## Slice implementado: grafo, sin custodia

- ✅ DAG + validación acíclica (DFS), mutación de N nodos por adenda
- ✅ Firmas solo de afectados + funder, ejecución atómica (todo o nada)
- ✅ `preview_impact` y `get_dashboard` (tablero Funded/Unfunded, cobertura en bps)
- ✅ Settlement solo-estado (`release_batch`, `cancel_project` calcula reembolsable)
- ✅ Fondeo génesis `fund_node` (contable, con cap); `approve_node` exige `Funded`
- ✅ Validaciones: `deadline` futuro, `payee` inmutable, cap anti-overfunding en `fund_amendment`
- ✅ SDK 30 listo para Bell (CAP-84) cuando se defina el vault
- ❌ Sin movimientos de tokens: `fund_*` es contabilidad interna
- ❌ Sin Trustless Work: vive tras el puerto `modules::vault_adapter`

## Layout

```
src/
├── lib.rs            # #![no_std] + árbol de módulos
├── contract.rs       # fachada #[contractimpl] (solo delega)
├── error.rs          # AdendaError (15 variantes)
├── core/             # matemática pura: sin storage, auth ni eventos
│   ├── types.rs      # Project, Node, Amendment, ...
│   ├── dag.rs        # has_path + assert_valid_dependencies
│   ├── propagation.rs # afectados aguas abajo + firmantes requeridos
│   └── impact.rs     # simulate: presupuesto/plazo/fondeo
├── storage/          # acceso tipado (DataKey: Counter/Project/Node/Amendment/Version)
├── modules/          # casos de uso: auth + core + storage + eventos
│   ├── project.rs    # create_project, add_node, approve_node
│   ├── amendment.rs  # create/sign/fund + try_execute atómico
│   ├── settlement.rs # release_batch, cancel_project (sin transfers)
│   ├── views.rs      # preview_impact, get_dashboard
│   └── vault_adapter.rs  # PUERTO financiero (hoy: stub contable)
├── events/           # AmendmentCreated, SignAdded, VersionActivated,
│                     # FundsLocked, BatchReleased, ProjectCancelled
└── tests/            # setup + test_dag + test_amendment + test_settlement + test_propagation
```

## Endpoints

| Método | Auth | Efecto |
|---|---|---|
| `create_project(admin, funder) -> u64` | admin | proyecto en v1 + versión guardada |
| `add_node(pid, payee, amount, deadline, dependencies) -> u64` | admin | nodo Draft (valida dependencias + ciclos) |
| `approve_node(pid, nid)` | admin | Draft/Funded → Approved (dependencias deben estar Approved/Released) |
| `create_amendment(pid, changes) -> u64` | admin | valida, calcula firmantes + fondeo, emite evento |
| `sign_amendment(pid, aid, signer) -> bool` | signer | firma; `true` si con ella se ejecuta |
| `fund_amendment(pid, aid, from, amount) -> bool` | funder | suma contable; `true` si con ello se ejecuta |
| `fund_node(pid, nid, from, amount) -> NodeStatus` | funder | acredita nodo génesis (cap en `amount`); Draft→Funded al cubrir |
| `release_batch(pid, node_ids)` | admin | Approved+fondeado → Released (sin transfers) |
| `cancel_project(pid) -> i128` | admin | liquida Approved, cancela resto, retorna reembolsable |
| `preview_impact(pid, changes) -> AmendmentImpact` | — | simulación pura, no escribe |
| `get_dashboard(pid) -> ProjectDashboard` | — | presupuesto, cobertura_bps, nodos + `blocked` |

## Invariantes clave

- Atomicidad: sin firmas completas + fondeo total, el grafo no se mueve.
- Firmantes = funder + payees de mutados + cascada aguas abajo (dedup).
- Tocar un Approved lo devuelve a Funded/Draft (re-aprobación obligatoria).
- Released/Cancelled son inmutables; nodos jamás se borran.
- `coverage_bps`: 0–10000; presupuesto 0 → 10000.
- `Approved ⇒ Funded`: solo nodos totalmente fondeados se aprueban (y liberan).
- Caps: `fund_node ≤ amount`, `fund_amendment ≤ required_funding`; exceso revierte (`Overfunding = 402`).
- `deadline` debe ser futuro (`InvalidDeadline = 307`); `payee` inmutable tras crear.

## Cómo correr (desde `apps/`)

La suite y el estado de las pruebas de Bell se detallan en el [plan de pruebas](../../../docs/specs/06-test-plan.md).

```sh
# Pruebas unitarias del contrato
cargo +stable test --locked --manifest-path contracts/adenda/Cargo.toml

# Filtrar por módulo o por nombre de prueba
cargo +stable test --locked --manifest-path contracts/adenda/Cargo.toml test_propagation
cargo +stable test --locked --manifest-path contracts/adenda/Cargo.toml stays_on_v1_until_last_signature

# compilar (requiere stellar-cli >= 30)
stellar contract build --manifest-path contracts/adenda/Cargo.toml
# → contracts/adenda/target/wasm32v1-none/release/adenda.wasm

# desplegar en red local (o pnpm build:adenda, que hace build+deploy+bindings)
stellar contract deploy \
  --wasm contracts/adenda/target/wasm32v1-none/release/adenda.wasm \
  --source-account me --network local

# regenerar cliente TS en app-lib/clients/adenda/
stellar contract bindings typescript --contract-id <ID> --network local \
  --output-dir target/adenda-client --overwrite \
  && pnpm --dir target/adenda-client install --ignore-workspace \
  && pnpm --dir target/adenda-client run build \
  && rm -rf app-lib/clients/adenda \
  && cp -r target/adenda-client app-lib/clients/adenda
```

El cliente TS generado no se edita a mano (se regenera). Como el scaffold
reescribe `app-lib/clients/index.ts` en cada build sin conocer adenda, el
frontend debe importar el cliente por su ruta
(`@stellar-scaffold/app-lib/clients/adenda/dist/index.js`, ver `exports` en
`app-lib/package.json`), no desde el barrel.
