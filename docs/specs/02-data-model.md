# 02 · Modelo de datos — Adenda v1

**Estado:** propuesta para revisión · **Fecha:** 2026-11-29 · Calca con `core/types.rs`, `storage/*`, `events/*` reales.
Depende de: `01-architecture.md` (Bell, actores).

## 1. Principio de partición

| Dato | Dónde | Por qué |
|---|---|---|
| Dinero (`amount`, `funded_*`), estado, grafo, firmas | On-chain (storage) | Consenso, atomicidad, custodia |
| Transiciones (quién/cuándo/cuánto) | Eventos Soroban | Log auditable, filtros por topic, sin costo de storage |
| Nombres, descripciones, evidencias, PDFs, rationale | Off-chain (frontend v1) | Texto largo; on-chain solo referenciaría hashes |
| Derivados (cobertura, bloqueos, impacto) | Vistas calculadas | Nunca se almacenan; se computan en `views.rs` |

## 2. Entidades on-chain (storage persistente)

`DataKey = Counter | Project(pid) | Node(pid,nid) | Amendment(pid,aid) | Version(pid,ver)`

### `Project` — un proyecto por id global

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | u64 | `Counter+1` global, desde 1 |
| `admin` / `funder` | Address | Fijados en `create_project`; **no hay endpoint para rotarlos** (decisión pendiente §8) |
| `version` | u64 | Inicia en 1; +1 por adenda ejecutada |
| `node_count` / `amendment_count` | u64 | Secuenciales por proyecto, desde 1; nunca se reutilizan ni se borran |

### `Node` — un entregable/obligación

| Campo | Tipo | Reglas |
|---|---|---|
| `id` / `payee` | u64 / Address | `payee` **inmutable** tras crear (`NodeChange` no lo toca en target existente — validar: `payee: Option` solo se usa con `target: None`) |
| `amount` / `funded_amount` | i128 | `amount > 0` siempre; `funded_amount ≤ amount` en estados pre-release (vía adendas; sin overfunding: `fund_amendment` no capa por arriba — ⚠ ver §4) |
| `deadline` | u64 | Unix secs; sin validación de futuro (el admin puede fechar pasado — decisión: validar `deadline > now` en v1) |
| `dependencies` | Vec\<u64\> | Deben existir y no cerrar ciclo (`dag::assert_valid_dependencies`); génesis usa `CREATE_SENTINEL` |
| `tranches` | Vec\<NodeTranche\> | **RESERVADO, sin uso**: siempre vacío, ningún endpoint lo escribe. No borrar el campo (ABI futura, función 14 en `03-workflows`) |
| `status` | NodeStatus | Máquina §3; `Released/Cancelled` inmutables; nodos jamás se borran (`1..=node_count` enumera todo) |

### `NodeStatus` — máquina de estados

```
Draft ──fondeo──▶ Funded ──approve_node──▶ Approved ──release/cancel──▶ Released
  │                    │                        │
  │                    └──── adenda que lo toca ─┴──▶ Funded/Draft (re-aprobación obligatoria)
  └────cancel_project──▶ Cancelled ◀──── Funded/Approved-no-liberado ────┘
```

Transiciones reales: `approve_node` acepta `Draft|Funded` (⚠ permite aprobar sin fondeo — decisión §8);
`release_batch` exige `Approved + funded_amount ≥ amount`; adenda ejecutada sobre nodo tocado
recalcula `Funded/Draft` por cobertura.

### `Amendment` — propuesta de mutación en lote

| Campo | Tipo | Reglas |
|---|---|---|
| `changes` | Vec\<NodeChange\> | No vacío; cada cambio validado **antes** de cualquier write |
| `required_signers` | Vec\<Address\> | `funder + payees(afectados directos) + payees(cascada aguas abajo) + payees(nodos creados)`, dedup. **Funder siempre incluido** (corrige 01 §1) |
| `signatures` | Vec\<Address\> | `require_auth(signer)`; rechaza no-requerido y duplicado |
| `required_funding` / `funded_so_far` | i128 | `required = Σ montos(nodos nuevos) + Σ deltas positivos`; bajas de monto **no** devuelven nada (no hay negative funding) |
| `executed` | bool | Una sola vez; `try_execute` solo aplica con firmas completas **y** `funded_so_far ≥ required_funding` |

`NodeChange{target, payee, amount, deadline, dependencies}`: `target=None` ⇒ crear
(exige `payee + amount>0 + deadline`); `target=Some` ⇒ mutar (prohíbe `Released/Cancelled`,
exige ≥1 campo de `amount/deadline/dependencies`).

### `ProjectVersion` — snapshot por versión

`{version, budget, max_deadline, ledger}`. ⚠ **Solo agregados**: no guarda montos por nodo.
La auditoría fina ("¿quién aceptó qué monto?") se reconstruye con eventos §6, no con storage.
Si el jurado exige historial por nodo on-chain, agregar `NodeVersion(pid,nid,ver)` (costo: 1 write/nodo/adenda).

## 3. Dinero: unidad y flujos

- Unidad: **i128 en unidades mínimas USDC (7 decimales)**. Display: `monto / 10^7`.
- Fondeo adenda → nodos (en `apply`, ejecución atómica): nodo nuevo nace `funded_amount = amount`;
  suba `a > amount` suma el delta a `funded_amount`. El contrato **asume** que `funded_so_far`
  respalda los deltas — cierto porque `required_funding` = Σ deltas positivos y se exige completo.
- ⚠ **Overfunding sin capa**: `fund_amendment` acepta cualquier `amount > 0`; exceso queda en
  `funded_so_far` sin asignar a nodo (fondos atrapados en bóveda hasta `cancel_project`… que solo
  reembolsa `funded_amount` de nodos — el excedente de adenda **no se recupera**: bug a corregir
  en `vault_adapter`: capar en `required_funding` o acreditar excedente como remanente).
- `coverage_bps = funded*10000/budget` (cap 10000; budget ≤ 0 ⇒ 10000).

## 4. ⚠ Hallazgo: fondeo génesis inexistente

`add_node` crea `Draft` con `funded_amount = 0` y **ningún endpoint fondea nodos fuera de adendas**:
v1 nunca puede llegar a `Funded`, luego `release_batch` (exige cobertura total) es inalcanzable
sin una adenda que infle montos. Propuesta (requiere cambio de contrato, incluir en `04-contract-api`):

```
fund_node(pid, nid, from, amount) -> Result<NodeStatus, AdendaError>
  auth: funder · pull SAC + ledger · Draft→Funded al cubrir · evento FundsLocked(pid, aid=0, …)
```

Alternativa descartada: génesis-como-adenda-0 (fuerza firmas de proveedores antes de existir trabajo;
peor UX). `aid = 0` en eventos reserva el tópico "fondeo génesis" sin colisionar (adendas desde 1).

## 5. Vistas (computadas, no almacenadas)

- `preview_impact(pid, changes) -> AmendmentImpact{budget_before/after, delta, max_deadline_before/after, required_funding, affected}`: simula sin escribir; el frontend lo muestra **antes** de `create_amendment`.
- `get_dashboard(pid) -> ProjectDashboard{project_id, version, budget, funded, coverage_bps, at_risk, nodes}`:
  `blocked(n) = status==Draft || ∃dep ∉ {Approved, Released}`; `at_risk = |blocked|`.
  Costo O(N·deps); bien para decenas de nodos, paginar si >100 (decisión futura).
- Nice-to-have 01: agregar `vault_balance` (balance SAC real) para contrastar ledger vs bóveda en UI.

## 6. Eventos (log + filtros del watcher)

| Evento | Topics | Uso lector |
|---|---|---|
| `AmendmentCreated` | pid, aid (+`required_funding`, `signer_count`) | Abrir tarjeta "adenda pendiente" |
| `SignAdded` | pid, aid, signer (+`sig_count`) | Barra de progreso N/M firmas |
| `VersionActivated` | pid, aid (+`version`, `budget`) | Refrescar tablero, confetti vN |
| `FundsLocked` | pid, aid (+`from`, `amount`, `total_so_far`) | Progreso fondeo; con `aid=0` = génesis (§4) |
| `BatchReleased` | pid (+`count`) | Toast pagos; ⚠ sin detalle por nodo — el frontend re-lee dashboard |
| `ProjectCancelled` | pid (+`refundable`) | Estado terminal, monto devuelto |
| SAC `transfer` | `to=C_adenda`, `to_muxed_id` | Conciliación push→claim (01 §5.2) |

Filtro watcher push: `contractId == USDC_SAC && topics[to] == C_adenda && to_muxed_id == mux(pid,aid)`.

## 7. Metadata off-chain (v1: sin backend)

Tipos TS (frontend, `app/src/lib/meta.ts` — a crear en `05-ui-spec`):

```ts
type ProjectMeta  = { pid: number; name: string; client: string; description?: string; createdAt: string };
type NodeMeta     = { pid: number; nid: number; title: string; description?: string; evidenceURIs?: string[] };
type AmendmentMeta= { pid: number; aid: number; title: string; rationale: string; createdAt: string };
```

- Storage v1: `localStorage` + export/import JSON (suficiente para demo; multi-dispositivo fuera de alcance).
- v2: subir JSON a IPFS; guardar `meta_hash` on-chain (requiere +1 campo en `Project/Node/Amendment` — reservar nombres ahora: `meta_hash: Option<BytesN<32>>`).
- Evidencias de conformidad (fotos, PDFs): URIs en `NodeMeta.evidenceURIs`; el `approve_node` on-chain
  no las verifica en v1 (aprobación = firma del admin). Verificación con hash: v2.
- Regla de integridad: ante conflicto, **on-chain manda** (montos, estados, firmas); off-chain es decorativo.

## 8. Decisiones (resueltas 2026-11-29, implementadas en contrato)

1. `approve_node` exige `Funded` ✅ (invariante `Approved ⇒ releasable`).
2. `deadline` valida futuro ✅ (`InvalidDeadline = 307`).
3. Rotación `admin/funder`: fuera de v1 ✅ (sin endpoint).
4. `payee` inmutable: se capa ✅ (`InvalidChange` si `payee.is_some()` con `target=Some`).
5. Cap overfunding ✅: exceso revierte entero (`Overfunding = 402`), sin residuo.
