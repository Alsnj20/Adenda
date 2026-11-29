# 04 · API del contrato — Adenda v1

**Estado:** propuesta para revisión · **Fecha:** 2026-11-29 · Calca con `contract.rs`, `error.rs`, `events/*`.
Depende de: `01` (auth/actores), `02` (tipos/eventos), `03` (flujos).

## 1. Convenciones

- Montos `i128` en unidades mínimas USDC (7 decimales). Deadlines `u64` unix-secs, siempre futuros.
- `require_auth`: cada endpoint con auth la exige al actor indicado; el resto revierte `Unauthorized`
  (solo `fund_*` lo usa: otro firmante ≠ funder).
- Retorno `bool` en `sign/fund_amendment`: `false` = registrado pero pendiente, `true` = esta llamada
  ejecutó la adenda. El frontend celebra con `true` y re-lee `get_dashboard`.
- Todo `Err(u32)` revierte la tx: sin writes parciales. El código viaja por RPC; el texto vive en
  la tabla TS §4 (el contrato no manda strings).
- Lecturas (`preview_impact`, `get_dashboard`) vía simulación RPC: gratis, sin firma.

## 2. Endpoints (11)

### `create_project(admin: Address, funder: Address) -> u64`

Auth: `admin`. No falla (aparte de auth). Crea `Project{v:1, nodes:0, aids:0}` + `Version{v:1, 0, 0}`.
Retorna `pid`. Nota: `admin/funder` inmutables en v1 (02 §8.3).

### `add_node(pid, payee, amount, deadline, dependencies) -> u64`

Auth: `admin`. Crea nodo `Draft/funded=0`, valida deps + aciclicidad. Retorna `nid` secuencial.

| Error | Cuándo |
|---|---|
| `ProjectNotFound` 101 | pid inexistente |
| `InvalidAmount` 306 | amount ≤ 0 |
| `InvalidDeadline` 307 | deadline ≤ now |
| `DependencyNotFound` 202 | dep inexistente |
| `CycleDetected` 201 | dep cierra ciclo |

### `fund_node(pid, nid, from, amount) -> NodeStatus`

Auth: `from`, debe ser `funder`. Acredita génesis (contable hasta Bell-pull, 01 §5.1).
`Draft→Funded` al cubrir. Evento `FundsLocked(pid, aid=0, …)`. Retorna estado resultante.

| Error | Cuándo |
|---|---|
| `ProjectNotFound` 101 / `NodeNotFound` 102 | ids inexistentes |
| `Unauthorized` 305 | from ≠ funder |
| `InvalidAmount` 306 | amount ≤ 0 u overflow |
| `InvalidChange` 304 | nodo `Released/Cancelled` |
| `Overfunding` 402 | `funded+amount > amount` |

### `approve_node(pid, nid)`

Auth: `admin`. `Funded → Approved`. Exige deps `Approved/Released`.

| Error | Cuándo |
|---|---|
| `ProjectNotFound` 101 / `NodeNotFound` 102 | ids inexistentes |
| `NotApprovable` 401 | estado ≠ `Funded` (incluye `Draft` sin fondeo, `Approved` ya aprobado) |
| `DependencyNotFound` 202 | dep apunta a id inexistente (defensivo) |
| `DependencyNotApproved` 203 | alguna dep no está `Approved/Released` |

### `create_amendment(pid, changes: Vec<NodeChange>) -> u64`

Auth: `admin`. Valida todo antes de escribir; calcula `required_signers` (funder + afectados +
cascada + creados, dedup) y `required_funding` (Σ nuevos + Σ deltas positivos).
Emite `AmendmentCreated`. Retorna `aid` secuencial por proyecto.

| Error | Cuándo |
|---|---|
| `ProjectNotFound` 101 / `NodeNotFound` 102 | pid/target inexistente |
| `InvalidChange` 304 | lista vacía; target `Released/Cancelled`; cambio sin campos; `payee` con target |
| `InvalidAmount` 306 | amount ≤ 0 (nuevo o mutación) |
| `InvalidDeadline` 307 | deadline ≤ now |
| `DependencyNotFound` 202 / `CycleDetected` 201 | deps de cambio inválidas |

### `sign_amendment(pid, aid, signer) -> bool`

Auth: `signer`. Registra firma; dispara `try_execute`. Retorna `executed`.

| Error | Cuándo |
|---|---|
| `AmendmentNotFound` 103 | aid inexistente (revisado antes que auth: ojo fingerprinting, irrelevante en v1) |
| `AlreadyExecuted` 303 | adenda ya ejecutada |
| `NotRequiredSigner` 301 | signer ∉ `required_signers` |
| `AlreadySigned` 302 | firma duplicada |

### `fund_amendment(pid, aid, from, amount) -> bool`

Auth: `from`, debe ser `funder`. Acredita deltas (contable hasta Bell-pull). Dispara `try_execute`.
Emite `FundsLocked`. Retorna `executed`. Fondeo fraccionable; exceso revierte entero.

| Error | Cuándo |
|---|---|
| `ProjectNotFound` 101 / `AmendmentNotFound` 103 | ids inexistentes |
| `Unauthorized` 305 | from ≠ funder |
| `InvalidAmount` 306 | amount ≤ 0 u overflow |
| `AlreadyExecuted` 303 | adenda ya ejecutada |
| `Overfunding` 402 | `funded_so_far+amount > required_funding` |

### `release_batch(pid, node_ids: Vec<u64>)`

Auth: `admin`. Cada nodo `Approved + funded ≥ amount → Released` (+ transfers con Bell, 01 §5.3).
Todo-o-nada por llamada. Emite `BatchReleased(count)`.

| Error | Cuándo |
|---|---|
| `ProjectNotFound` 101 / `NodeNotFound` 102 | ids inexistentes |
| `NotApprovable` 401 | algún nodo no `Approved` o sin cobertura (revierte lote entero) |

### `cancel_project(pid) -> i128`

Auth: `admin`. Terminal: `Released` intactos, `Approved → Released` (+pago), resto `→ Cancelled`
y su `funded_amount` al funder en un transfer. Emite `ProjectCancelled(refundable)`.
Retorna total reembolsado. Propuestas pendientes quedan huérfanas (03 §7.3).

| Error | Cuándo |
|---|---|
| `ProjectNotFound` 101 | pid inexistente |

### `preview_impact(pid, changes) -> AmendmentImpact` (lectura)

Sin auth. Misma validación que `create_amendment` (mismos errores); no escribe.
`{budget_before/after, delta, max_deadline_before/after, required_funding, affected}`.

### `get_dashboard(pid) -> ProjectDashboard` (lectura)

Sin auth. `{project_id, version, budget, funded, coverage_bps, at_risk, nodes: NodeView[]}`.
`NodeView{…, status, blocked}` con `blocked = Draft || dep ∉ {Approved,Released}`.
Errores: `ProjectNotFound` 101 (defensivo `NodeNotFound` 102).

## 3. Eventos (firma para filtros RPC)

`AmendmentCreated(pid, aid | required_funding, signer_count)` ·
`SignAdded(pid, aid, signer | sig_count)` ·
`VersionActivated(pid, aid | version, budget)` ·
`FundsLocked(pid, aid | from, amount, total_so_far)` (`aid=0` = génesis) ·
`BatchReleased(pid | count)` · `ProjectCancelled(pid | refundable)`.
Topics = campos antes de `|` (02 §6). `BatchReleased` no detalla nodos: tras recibirlo, re-leer dashboard.

## 4. Tabla de errores TS (frontend, `app/src/lib/adenda-errors.ts` — a crear en 05)

```ts
export const ADENDA_ERRORS: Record<number, { msg: string; action: string }> = {
  101: { msg: "Proyecto inexistente", action: "Revisa el ID o recarga." },
  102: { msg: "Nodo inexistente", action: "Recarga el tablero." },
  103: { msg: "Adenda inexistente", action: "Recarga pendientes." },
  201: { msg: "Dependencia circular", action: "Elige dependencias que no cierren un ciclo." },
  202: { msg: "Dependencia inexistente", action: "Recarga el grafo." },
  203: { msg: "Dependencia sin aprobar", action: "Aprueba primero los nodos previos (orden DAG)." },
  301: { msg: "No eres firmante requerido", action: "Solo afectados + fondeador firman." },
  302: { msg: "Ya firmaste", action: "Espera al resto de firmantes." },
  303: { msg: "Adenda ya ejecutada", action: "Recarga: el grafo ya avanzó de versión." },
  304: { msg: "Cambio inválido", action: "Revisa targets, payees y estados." },
  305: { msg: "No autorizado", action: "Conecta la wallet con el rol correcto." },
  306: { msg: "Monto inválido", action: "Monto > 0." },
  307: { msg: "Fecha en pasado", action: "Elige una fecha futura." },
  401: { msg: "Nodo no liberable", action: "Debe estar Approved y 100% fondeado." },
  402: { msg: "Excede el fondeo requerido", action: "Fondea exactamente el pendiente." },
};
export const adendaError = (code: number) =>
  ADENDA_ERRORS[code] ?? { msg: `Error ${code}`, action: "Reintenta o recarga." };
```

## 5. Cliente TS y versionado ABI

- Generación: `stellar contract bindings typescript` → `app-lib/clients/adenda/` (pasos en README
  del contrato). No editar a mano: se regenera. Importar por ruta
  (`@stellar-scaffold/app-lib/clients/adenda/dist/index.js`), no desde el barrel (scaffold lo reescribe).
- Versión ABI = versión del doc (v1 hoy). Regla: cambios aditivos (endpoints/errores/eventos nuevos)
  no rompen clientes viejos; cambios de firma o semántica exigen bump + regenerar + nota en este doc.
- Sin migraciones de storage en v1: un redeploy con layout distinto parte de ledger vacío
  (testnet: redeploy + re-seed con guion; mainnet futura: diseñar migración antes del primer deploy).
