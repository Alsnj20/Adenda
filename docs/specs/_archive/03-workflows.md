# 03 · Workflows — Adenda v1

**Estado:** propuesta para revisión · **Fecha:** 2026-11-29 · Calca con endpoints y reglas vigentes.
Depende de: `01-architecture.md` (actores, Bell), `02-data-model.md` (estados, eventos).
Máquina de estados del nodo: ver 02 §3 (no se repite aquí).

## 1. Mapa de flujos

| # | Flujo | Actor(es) | Endpoints | Termina cuando |
|---|---|---|---|---|
| W1 | Setup génesis | admin, funder | `create_project → add_node ×N → fund_node ×N → approve_node ×N` | nodos `Approved`, proyecto operable |
| W2 | Adenda | admin, funder, afectados | `preview_impact → create_amendment → sign ×M → fund_amendment ×K` | `VersionActivated` (o abandono: propuesta queda `executed=false` eterna) |
| W3 | Cobro | admin | `approve_node ×N → release_batch` | nodos `Released`, USDC en payees |
| W4 | Cancelación | admin | `cancel_project` | `Approved→Released`, resto `Cancelled`, reembolso al funder |
| W5 | Push Bell + claim | funder (wallet simple), admin | transfer a `W…` → `claim_push_deposit` | como W2-fondeo (flujo secundario, 01 §5.2) |
| W6 | Liberación parcial (función 14) | — | **propuesta §6** | — |

Reglas transversales: firmas en cualquier orden; fondeo fraccionable en K llamadas (con cap);
todo `Err` revierte la tx completa (los writes parciales de un lote no persisten);
propuestas no ejecutadas no caducan ni se cancelan en v1 (decisión §7.3).

## 2. W1 — Setup génesis

```mermaid
sequenceDiagram
    participant PM as AndesTech (admin)
    participant CL as Cliente (funder)
    participant C as C_adenda
    PM->>C: create_project(admin, funder) → pid
    PM->>C: add_node × 4 (DAG + deadlines futuros)
    CL->>C: fund_node × 4 (pull; cap = amount c/u)
    C-->>CL: Funded × 4
    PM->>C: approve_node(1) → (2) → (3) → (4)
    Note over PM,C: orden DAG obligatorio:<br/>dep debe estar Approved/Released
```

Precondiciones: `add_node` exige dependencias existentes + acíclicas + `deadline > now`;
`fund_node` exige `from == funder`, nodo no `Released/Cancelled`, `funded+amount ≤ amount`;
`approve_node` exige `Funded` + deps `Approved/Released`.
Fallo típico: aprobar Diseño antes que Datos → `DependencyNotApproved` (nada cambia).

## 3. W2 — Adenda (flujo principal)

```mermaid
sequenceDiagram
    participant PM as AndesTech (admin)
    participant SG as Firmantes (funder + afectados)
    participant CL as Cliente (funder)
    participant C as C_adenda
    PM->>C: preview_impact(pid, changes)
    C-->>PM: {delta, required_funding, affected}
    PM->>C: create_amendment(pid, changes) → aid
    C-->>PM: AmendmentCreated(required_funding, signer_count)
    loop cada firmante, cualquier orden
        SG->>C: sign_amendment(pid, aid, signer)
        C-->>SG: false (falta algo) / true (¡se ejecutó!)
    end
    loop fondeo fraccionable, cap required_funding
        CL->>C: fund_amendment(pid, aid, amount)
        C-->>CL: false (falta algo) / true (¡se ejecutó!)
    end
    Note over C: try_execute tras CADA firma y fondeo:<br/>firmas completas + funded ≥ required<br/>⇒ apply + version+1 + VersionActivated
```

Puntos finos:

- `preview_impact` es lectura pura: el frontend **debe** mostrarla y pedir confirmación antes de
  `create_amendment` (el delta presupuestario es el dato que el funder firma).
- `create_amendment` rechaza: cambios vacíos, targets `Released/Cancelled`, ciclos nuevos,
  `payee` con target, deadlines pasados. Todo validado antes del primer write.
- Firmas/fondeo son conmutativos: el último evento (firma o fondeo) dispara la ejecución y
  recibe `true`; los demás reciben `false`. El frontend usa ese booleano para el confetti,
  no un segundo `get_dashboard` especulativo (igual debe re-leer tras `true`).
- Tras ejecutar: nodos tocados `Approved → Funded/Draft` (re-aprobación obligatoria en W3);
  nodos creados nacen `Funded` cubiertos; `Version(pid,ver)` guarda `{budget, max_deadline, ledger}`.
- Casos que **no** mueven el grafo: firma de no-requerido (`NotRequiredSigner`), firma duplicada
  (`AlreadySigned`), fondeo con exceso (`Overfunding`), cualquier llamada post-ejecución
  (`AlreadyExecuted`). Todos revierten sin side effects.

## 4. W3/W4 — Cobro y cancelación

```mermaid
sequenceDiagram
    participant PM as AndesTech (admin)
    participant C as C_adenda
    participant U as USDC SAC
    alt W3: cobro normal
        PM->>C: approve_node × N (orden DAG)
        PM->>C: release_batch([ids])
        C->>U: transfer × N a payees
        C-->>PM: BatchReleased(count)
    else W4: cancelación
        PM->>C: cancel_project(pid)
        C->>U: transfer Approved → payees
        C->>U: transfer agregado resto → funder
        C-->>PM: ProjectCancelled(refundable)
    end
```

- `release_batch` exige por nodo `Approved + funded ≥ amount`; un solo nodo inelegible revierte
  **todo el lote** (`NotApprovable`). El frontend debe filtrar con `get_dashboard` antes de llamar.
- Nota función 12 (split payments): es este mismo flujo — un `release_batch` parte el monto en N
  transfers directos a cada payee en una sola tx, sin pasar por el coordinador.
- `cancel_project` es terminal e irreversible: `Released` se conservan, `Approved` se pagan,
  `Draft/Funded` se cancelan y su `funded_amount` vuelve al funder en un transfer agregado.
  Retorna el total reembolsado. ⚠ Las `Amendment` pendientes quedan huérfanas (`executed=false`
  para siempre): el frontend debe ocultarlas tras `ProjectCancelled`.
- Con Bell-pull (01 §5.1/5.3) los transfers ocurren en la misma tx que el cambio de estado.

## 5. W5 — Push a `W…` + claim (secundario)

1. Frontend deriva `W(pid,aid)`, `mux_id = (pid<<32)|aid`; muestra QR/dirección + monto exacto.
2. Funder envía desde wallet simple/exchange. SAC acredita a `C_adenda`, evento con `to_muxed_id`.
3. Watcher frontend (RPC `getEvents`, filtro 02 §6) muestra "detectado, pendiente de acreditar".
4. `admin.claim_push_deposit(pid, aid, amount)`: verifica
   `ledger_total + amount ≤ usdc.balance(C_adenda)` (01 §6), acredita, `FundsLocked`, `try_execute`.
5. Si el monto pusheado ≠ pendiente exacto: se acredita lo recibido (fondeo parcial válido);
   el resto sigue pendiente por pull o más push. Nunca se acredita de más (invariante balance).

## 6. W6 — Liberación parcial, propuesta (función 14, fuera de v1-core)

Problema: hoy el cobro es todo-o-nada por nodo. Caso: 6/10 reportes entregados → 60 % al proveedor,
40 % de vuelta. Diseño propuesto (usa `Node.tranches`, hoy reservado):

```
define_tranches(pid, nid, [(pct_bps, label)])   // admin, pre-approval; Σ = 10000
  → plum: InvalidChange si nodo Approved/Released, si Σ ≠ 10000, si ya liberó algo
release_tranche(pid, nid, tranche_idx)          // admin; exige nodo Approved + tranche !released
  → transfer(amount × pct / 10000) al payee; tranche.released = true
  → nodo → Released cuando todas liberadas (o cancel_project liquida resto)
```

Alternativa descartada: `release_partial(pid, nid, amount)` arbitrario — montos libres rompen la
trazabilidad "tramo = entregable verificable" y complican `cancel_project` (prorrateo ambiguo).
Con tramos, cancelar = pagar tramos liberables pendientes + reembolsar el resto, misma fórmula.
Requiere: 2 endpoints + `TrancheDefined/TrancheReleased` eventos + UI de tramos (05).
Estimación: +3 tests (define/release/cancel-con-tramos). No toca `core/dag|propagation|impact`.

## 7. Decisiones y matriz de fallos

Decisiones v1:

1. Sin caducidad/cancelación de propuestas: una adenda a medio firmar vive eterna. El admin la
   ignora creando otra; el frontend muestra "stale" si hay una propuesta posterior ejecutada. (v2: `expire_amendment`.)
2. Sin reintento parcial en `release_batch`: diseñado así a propósito (atomicidad del lote).
3. Tras `cancel_project`, proposals pendientes se ocultan en UI (no se borran on-chain).

| Si pasa esto… | El contrato… | El frontend debe… |
|---|---|---|
| Fondean de más | `Overfunding`, revierte | mostrar pendiente exacto antes de firmar |
| Firman sin ser requeridos | `NotRequiredSigner` | ocultar botón Firmar a no-afectados |
| Aprueban sin fondeo / sin deps | `NotApprovable` / `DependencyNotApproved` | guiar orden DAG + estado funded |
| Lote con 1 nodo inelegible | revierte lote entero | pre-filtrar elegibles vía dashboard |
| Adenda toca nodo `Released` | `InvalidChange` en `create` | impedir seleccionar nodos cerrados |
| Cancelan con adendas pendientes | las huérfanas quedan `executed=false` | ocultarlas tras `ProjectCancelled` |
