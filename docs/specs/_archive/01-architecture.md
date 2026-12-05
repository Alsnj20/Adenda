# 01 · Arquitectura — Adenda v1 (Bell / CAP-84)

**Estado:** propuesta para revisión · **Fecha:** 2026-11-29 · **Decisión custodia:** ABIERTA (ver §0).
**Diseño de referencia:** este doc detalla la Opción 1 Bell (C_adenda bóveda única + `W…` por adenda).
Migración a híbrida por `modules::vault_adapter` sin tocar `core/*`, sea cual sea la decisión.
**Fuente protocolo:** Stellar Docs, guía *Send to and receive payments from Contract Accounts*
(ver §9); JS SDK ≥ v17.3.0 para parsear `W…`.

## 0. Decisión abierta: Bell vs Trustless Work vs Híbrido

Rescatado de `docs/adenda.md` §3 (corregido: el SAC acredita al `C` subyacente y el ID viaja en
el evento `to_muxed_id`; el contrato no "descompone la W" solo — ver §4). El contrato maestro
C_adenda aloja N proyectos y gestiona grafo, firmas, impacto y versiones en las tres opciones:

```
                 ┌──────────────────────────────────────────────┐
                  │          CONTRATO MAESTRO: C_ADENDA          │
                  │ (Gestiona Grafo, Firmas, Impacto y Versiones)│
                  └──────────────────────┬───────────────────────┘
                                         │
        ┌────────────────────────────────┼──────────────────────────────┐
        ▼                                ▼                              ▼
┌────────────────────────┐   ┌────────────────────────┐   ┌────────────────────────┐
│    OPCIÓN 1: BELL      │   │OPCIÓN 2: TRUSTLESS WORK│   │   OPCIÓN 3: HÍBRIDO    │
│ (Custodia Centralizada)│   │(Custodia Fragmentada)  │   │  (Gateway + Custodia)  │
├────────────────────────┤   ├────────────────────────┤   ├────────────────────────┤
│ • C_adenda es la       │   │ • C_adenda delega      │   │ • Recepción vía Bell   │
│   única bóveda.        │   │   custodia a N         │   │   (W_adenda_ID).       │
│ • Direcciones W…       │   │   contratos C_escrow.  │   │ • Conciliación por ID  │
│   (CAP-84) por adenda. │   │ • 1 escrow por cada    │   │   y grafo en C_adenda. │
│ • Contabilidad interna │   │   adenda/hito.         │   │ • Custodia real en     │
│   por adenda/nodo.     │   │ • Sin direcciones W…   │   │   C_escrow de TW.      │
└────────────────────────┘   └────────────────────────┘   └────────────────────────┘
```

**Opción 1 — Bell (bóveda centralizada).** El cliente transfiere USDC a `W_adenda_ID` (o invoca
pull con `aid` explícito); el SAC acredita a C_adenda; el ID se concilia por evento y el grafo
avanza si hay firmas + fondeo; pagos y reembolsos salen de C_adenda a wallets `G…`.
Pros: 0 contratos extra, menor gas, conciliación nativa sin dependencias.
Contras: C_adenda asume todo el riesgo de custodia y contabilidad interna (no auditado).

**Opción 2 — Trustless Work (custodia fragmentada).** Al aprobarse cada adenda, C_adenda pide a
la factoría TW un `C_escrow_ID` y guarda el mapa `adenda → escrow`; el cliente fondea el escrow
directo; C_adenda lee su estado y avanza el grafo; la liberación se delega por llamadas cruzadas.
Pros: custodia auditada y estandarizada; dispute resolver nativo (cubre función 13 en producción).
Contras: gas de N despliegues; sin direcciones `W…`; dependencia de factoría TW en la red objetivo.

**Opción 3 — Híbrida (gateway Bell + custodia TW).** Recepción vía `W…`, C_adenda concilia por ID
y en la misma transacción fondea el `C_escrow` de TW; la custodia física vive segregada en TW y
los pagos salen por `release_milestone` tras validar el grafo.
Pros: conciliación por ID on-chain + custodia segregada auditada; compatible con wallets simples.
Contras: mayor complejidad y autorizaciones encadenadas Cliente → C_adenda → C_escrow.

Criterios para decidir (sin cerrar): robustez de la demo (1 < 2 < 3 en piezas móviles) vs
custodia lista para producción (1 < 3 < 2 en auditoría). El puerto `vault_adapter` (§3.2) permite
empezar en 1 y migrar a 3 sin tocar `core/*`, storage ni eventos.

## 1. Actores y `require_auth`

| # | Actor (Rust) | Rol real | Endpoints que ejecuta (con `require_auth`) | Qué autoriza / recibe |
|---|---|---|---|---|
| 1 | Admin (`project.admin`) | PM / contratista principal (ej. AndesTech) | `create_project`, `add_node`, `create_amendment`, `approve_node`, `release_batch`, `cancel_project` | Estructura el DAG, propone cambios, valida conformidad técnica, gatilla pagos o cancelación |
| 2 | Fondeador (`project.funder`) | Cliente que aporta capital | `sign_amendment` (siempre; `propagation` lo incluye), `fund_amendment` | Aprueba presupuesto, deposita USDC, recibe reembolso de nodos no ejecutados en `cancel_project` |
| 3 | Subcontratistas (`node.payee`) | Proveedores que ejecutan cada nodo (Datos, Diseño, Auditoría) | `sign_amendment` (solo afectados) | Firman solo adendas que tocan su nodo o un ancestro (cascada). Cobran en `release_batch` o liquidación parcial |

Corrección 2026-11-29 (ver 02 §2): el funder integra `required_signers` **siempre**, sin excepción por delta ≤ 0.

## 2. Mapa del sistema (v1)

```mermaid
flowchart LR
    FE[Frontend<br/>Vite + Freighter] -->|invoke| C[C_adenda<br/>Soroban SDK 30]
    FE -->|SAC transfer to W…| USDC[USDC SAC<br/>testnet]
    USDC -->|saldo| C
    C -->|transfer / transfer_from| USDC
    FE -->|RPC getEvents<br/>to_muxed_id| USDC
    C -->|eventos| FE
```

Componentes:

- **C_adenda**: grafo DAG, adendas, contabilidad interna, bóveda. Un solo despliegue para N proyectos.
- **USDC SAC**: token real; único custodio de valor. C_adenda nunca emite ni envuelve nada.
- **Frontend**: construye `W…`, invoca endpoints, lee `preview_impact` / `get_dashboard`, observa eventos RPC.
- **Sin backend en v1**: la conciliación push→crédito la hace el frontend contra eventos RPC (§5.2).
  Si el watcher frontend resulta frágil en demo, el fallback es flujo pull 100 % (§5.1).

## 3. Contrato C_adenda (código real en `apps/contracts/adenda/src/`)

Layout implementado (slice grafo, sin custodia — este spec define la custodia):

```
core/      types.rs (Project, Node, Amendment, NodeChange, vistas)
           dag.rs (has_path, assert_valid_dependencies)
           propagation.rs (afectados + firmantes)
           impact.rs (simulate: presupuesto/plazo/fondeo)
storage/   DataKey::{Counter, Project(pid), Node(pid,nid), Amendment(pid,aid), Version(pid,ver)}
modules/   project.rs | amendment.rs | settlement.rs | views.rs | vault_adapter.rs ← PUERTO
events/    AmendmentCreated, SignAdded, VersionActivated, FundsLocked, BatchReleased, ProjectCancelled
```

### 3.1 Endpoints y deltas Bell

| Método | Auth | Hoy (grafo) | Delta Bell v1 |
|---|---|---|---|
| `create_project(admin, funder)` | admin | ✅ | sin cambio |
| `add_node(...)` | admin | ✅ | sin cambio |
| `approve_node(pid, nid)` | admin | ✅ | sin cambio |
| `create_amendment(pid, changes)` | admin | ✅ | sin cambio |
| `sign_amendment(pid, aid, signer)` | signer | ✅ | sin cambio |
| `fund_amendment(pid, aid, from, amount)` | funder | contable, sin tokens | **pull**: `usdc.transfer_from(from, C_adenda, amount)` + crédito ledger (§5.1) |
| `claim_push_deposit(pid, aid, amount)` | admin | — | **NUEVO**: acredita push a `W…` con invariante balance (§5.2) |
| `release_batch(pid, node_ids)` | admin | solo-estado | **transfers**: `usdc.transfer(C_adenda → payee)` por nodo |
| `cancel_project(pid)` | admin | solo-estado, retorna reembolsable | **transfers**: paga Approved, reembolsa resto al funder |
| `preview_impact` / `get_dashboard` | — | ✅ | sin cambio (agregar `vault_balance` a dashboard: nice-to-have) |

Token USDC: dirección SAC guardada en storage al `create_project` (o constante por red).
Recomendación: parámetro `usdc: Address` en `create_project` → multiproject/multired sin redeploy.

### 3.2 `vault_adapter.rs` — el puerto financiero

Todo movimiento de tokens vive aquí; `core/*` no cambia nunca por motivos financieros:

```rust
// Firmas objetivo (hoy solo existe record_accounting_deposit)
pub fn pull_deposit(env, usdc: &Address, from: &Address, amount: i128) -> Result<(), AdendaError>
pub fn claim_push(env, usdc: &Address, expected_total: i128) -> Result<(), AdendaError>
pub fn pay(env, usdc: &Address, to: &Address, amount: i128) -> Result<(), AdendaError>
pub fn refund(env, usdc: &Address, to: &Address, amount: i128) -> Result<(), AdendaError>
```

Migración a híbrida (§8) = reimplementar estas 4 funciones contra `TrustlessWorkClient`.

## 4. Bell / CAP-84: semántica real que condiciona el diseño

1. `W…` = dirección `C` + ID 64 bits. Para Adenda: `W = mux(C_adenda, aid)` — **un ID por adenda**.
   IDs de adenda son `u64` autoincrementales por proyecto → colisión imposible dentro del contrato
   si se codifica `(pid, aid)`; con 64 bits: `mux_id = (pid << 32) | aid` (límite 2³² por nivel, de sobra).
2. El frontend pasa la `W…` como `to` del `transfer` SAC. El SAC acredita al `C` subyacente;
   el ID aparece en el evento como topic `to_muxed_id`, con `to = C_adenda`.
3. **El contrato no ve el ID on-chain al recibir.** Por eso v1 usa dos flujos (§5):
   pull (el ID va en el argumento `aid`) y push+claim (el ID se concilia off-chain vía eventos).
4. SDK: frontend con `stellar-sdk` JS **≥ v17.3.0** (v16.4.0 decodifica el XDR pero `Address` rechaza `W…`).

## 5. Flujos de fondeo

### 5.1 Flujo primario — pull (wallets dApp, Freighter)

```
funder.fund_amendment(pid, aid, amount)
  1. require_auth(funder); validaciones (adenda existe, !executed, amount > 0)
  2. usdc.transfer_from(funder → C_adenda, amount)   // funder firmó en su wallet
  3. ledger(pid,aid) += amount  (checked_add → InvalidAmount)
  4. FundsLocked(pid, aid, from, amount)
  5. try_execute: firmas completas + funded_so_far ≥ required_funding → aplica mutaciones, v+1, VersionActivated
```

Atómico: si `transfer_from` falla, revierte todo. Sin `W…` en este camino.

### 5.2 Flujo secundario — push a `W…` + claim (wallets simples, exchange)

```
1. Frontend deriva W(pid,aid); cliente envía USDC con su wallet a W…
2. SAC acredita a C_adenda; evento transfer{to: C_adenda, to_muxed_id: mux_id}
3. Frontend (watcher RPC getEvents) muestra "depósito detectado, pendiente de acreditar"
4. admin.claim_push_deposit(pid, aid, amount)
     require_auth(admin)
     assert(ledger_total_all + amount ≤ usdc.balance(C_adenda))  // invariante §6
     ledger(pid,aid) += amount; FundsLocked(...); try_execute(...)
```

El claim es acreditable por cualquiera que pruebe el invariante; se restringe a admin
para tener un responsable del barrido y evitar spam de eventos. El invariante de balance
hace imposible acreditar dinero inexistente aunque el watcher mienta.

### 5.3 Liberación y cancelación

- `release_batch`: por cada nodo `Approved + funded_amount ≥ amount` (y deps `Approved/Released`):
  `usdc.transfer(C_adenda → payee, amount_efectivo)`; estado → `Released`; evento `BatchReleased`.
  Todo o nada por llamada (si un transfer falla, revierte el lote).
- `cancel_project`: `Released` se conservan; `Approved` se pagan; resto → `Cancelled` y su
  `funded_amount` vuelve al funder en **un solo transfer agregado**; evento `ProjectCancelled`;
  retorna total reembolsado.

## 6. Invariantes contables (anti-doble-retiro)

1. `Σ ledger(pid,aid) + Σ funded_amount(nodos) ≤ usdc.balance(C_adenda)` — verificar en cada
   `claim_push_deposit` (el pull lo cumple por construcción: el SAC movió los fondos en la misma tx).
2. `checked_add` en todo incremento; `InvalidAmount` ante overflow.
3. Un nodo `Released/Cancelled` es inmutable y sus fondos salen una sola vez
   (transición de estado + transfer en la misma invocación).
4. Tocar un nodo `Approved` vía adenda lo devuelve a `Funded/Draft` (re-aprobación obligatoria).
5. Nodos jamás se borran (`1..=node_count` siempre enumera el set completo).
6. Reentrancy: Soroban no reentra al mismo contrato en un `transfer` SAC saliente hacia
   `G…`; aun así, seguir checks-effects-interactions (actualizar estado antes de transferir).

Errores nuevos sugeridos (serie 4xx/5xx): `VaultUnderfunded = 403`, `PushUnproven = 404` (`402 = Overfunding`, ya usado por caps contables).

## 7. Secuencia — lifecycle de adenda con Bell (historia AndesTech)

```mermaid
sequenceDiagram
    participant PM as AndesTech (admin)
    participant CL as Cliente (funder)
    participant D as Datos/Diseño/Auditoría
    participant C as C_adenda
    participant U as USDC SAC
    PM->>C: create_amendment(pid, +$1000 Datos, +$600 Diseño, +$400 Audit)
    C-->>PM: aid=2, required=$2000, signers={CL,D,D,D}
    D->>C: sign_amendment × 3
    CL->>C: sign_amendment (budget_delta > 0)
    CL->>C: fund_amendment(pid, 2, $2000)
    C->>U: transfer_from(CL → C, $2000)
    U-->>C: ok
    C->>C: firmas ✓ + fondeo ✓ → aplica, v1→v2
    C-->>PM: VersionActivated(2)
    PM->>C: approve_node × 3 (en orden DAG)
    PM->>C: release_batch([1,2,3])
    C->>U: transfer × 3 a payees
```

## 8. Camino a híbrida (Opción 3), sin rewrite

Cuando se adopte Trustless Work: `fund_amendment` mantiene su firma; por dentro
`vault_adapter::pull_deposit` hace `transfer_from(funder → C_adenda)` + `C_escrow.fund_escrow(amount)`
en la misma tx; `pay/refund` delegan a `release_milestone`. `W…` y `claim_push_deposit` se conservan
(enumera igual: el ID sigue identificando la adenda). `core/*`, storage y eventos no cambian.

## 9. Referencias y riesgos

Referencias: Stellar Docs *Send to and receive payments from Contract Accounts*
(`to_muxed_id`, SAC acredita al `C`; verificado vía Raven 2026-11-29); CAP-84; js-stellar-sdk ≥ v17.3.0.

| Riesgo | Mitigación v1 |
|---|---|
| Custodia no auditada en C_adenda | Alcance mínimo de `vault_adapter` (4 fns), invariante §6, test de balance en cada flujo |
| Watcher push frágil | Pull es el flujo demo; push es secundario documentado, no bloquea |
| Coordinación N firmas en demo | Cuentas pre-fondeadas + guion (ver 07-demo-script) |
| `transfer_from` requiere auth funder | Freighter firma invocación; flujo estándar Soroban |

Abierto para 02-data-model: schema de metadata off-chain (nombres, evidencias) y
`vault_balance` en dashboard. Para 03-workflows: secuencias release/cancel y máquina de estados.
