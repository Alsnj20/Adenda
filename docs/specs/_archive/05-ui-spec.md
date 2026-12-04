# 05 · UI spec — Adenda v1

**Estado:** propuesta para revisión · **Fecha:** 2026-11-29 · Calca con stack real (`apps/app/`).
Depende de: `01–04` (flujos, API, errores). Demo: 100 % flujo pull (ver §9).

## 1. Stack real y piezas nuevas

Existe: React 19 + react-router v7 + CSS modules + `@tanstack/react-query` + `WalletProvider`
(`address`, `signTransaction`) + `NotificationProvider` (toasts) + `ConnectAccount` en header.
Cliente contrato: importar por ruta `@stellar-scaffold/app-lib/clients/adenda/dist/index.js` (04 §5).

Archivos a crear (sin nuevas dependencias):

```
app/src/lib/
  adenda-client.ts    # wrap del binding: assembly + sign + send + parse Err(u32)
  adenda-errors.ts    # tabla 04 §4
  adenda-meta.ts      # ProjectMeta/NodeMeta/AmendmentMeta + localStorage + export/import (02 §7)
  adenda-format.ts    # stroops→USDC (÷10⁷), fechas, truncar Address (GABC…XYZ)
  adenda-graph.ts     # layout por capas del DAG (Kahn) + coordenadas SVG (~80 líneas, sin libs)
app/src/hooks/
  useDashboard.ts     # react-query: get_dashboard(pid) + polling 8s + refetch tras mutación
  useAmendment.ts     # estado propuesta pendiente (lectura storage directa: Amendment(pid,aid))
  useRole.ts          # address → admin | funder | payee-de[n] | outsider (para gating)
app/src/pages/
  ProjectPage.tsx     # P1 dashboard (ruta /p/:pid)
  AmendmentPage.tsx   # P3 pendiente (ruta /p/:pid/a/:aid)
  SetupPage.tsx       # P4 génesis (ruta /setup)
app/src/components/
  KpiBar.tsx, NodeTable.tsx, DagGraph.tsx, AmendmentWizard.tsx,
  SignFundPanel.tsx, RoleBadge.tsx, ActorSwitcher.tsx (solo demo/dev)
```

## 2. Rutas

| Ruta | Página | Acceso |
|---|---|---|
| `/` | Home existente + entrada "Abrir proyecto" (input pid, default último usado) | público (lectura) |
| `/p/:pid` | P1 dashboard: KPIs + semáforo + grafo + tabla + wizard | lectura pública; mutaciones exigen wallet |
| `/p/:pid/a/:aid` | P3 adenda pendiente: progreso + firmar/fondear | wallet con rol |
| `/setup` | P4 crear proyecto + nodos + fondeo génesis | wallet (será admin) |
| `/debug/*` | scaffold existente, intacto | dev |

## 3. P1 — Dashboard proyecto (pantalla principal)

```
┌ Adenda · AndesTech — Portal Minero ───────────── v2 🟢 ──── Role: Admin ──┐
│ Presupuesto $13,500 │ Cobertura ████████░░ 83% │ En riesgo: 3 │ [Export JSON]│
├ DAG ───────────────────────────────────────────────────────────────────────┤
│  ┌─────────┐    ┌─────────┐    ┌─────────┐     ┌─────────┐                  │
│  │1 Datos  │───▶│2 Diseño │───▶│3 Audit. │     │4 Redac. │                  │
│  │🟡 Parcial│    │🟡 Parcial│    │🟡 Parcial│     │🟢 Released│               │
│  └─────────┘    └─────────┘    └─────────┘     └─────────┘                  │
├ Nodos ─────────────────────────────────────────────────── [+ Proponer adenda]┤
│ # │ Nodo (título meta) │ Monto │ Fondeado │ Estado │ Deps │ Alertas │ Acción │
│ 1 │ Datos ETL … │ $5,000 │ $5,000 │ Funded │ — │ Re-aprobar │ [Aprobar]     │
│ …                                                                         │
├ Adendas pendientes ────────────────────────────────────────────────────────┤
│ #1 v1→v2 +$2,000 · firmas 3/4 · fondeo $1,500/$2,000 · [Ver] [Firmar]      │
└────────────────────────────────────────────────────────────────────────────┘
```

- KPIs desde `ProjectDashboard`: `budget`, `coverage_bps` (barra), `at_risk`. Versión `v{version}`.
- `DagGraph`: SVG casero, layout por capas (longitud de cadena crítica), flechas deps, click nodo →
  scroll a fila. N ≤ 20 en demo; sin zoom ni drag en v1.
- Tabla: título/descripción desde meta off-chain (fallback `Nodo {id} → {payee…}`); columna Alertas
  deriva de `blocked` + estado (02 §5): "Falta fondeo", "Depende de #N", "Re-aprobar", "Listo".
- Acciones por fila según `useRole` + estado: admin→Aprobar/Liberar; funder→Fondear (si Draft);
  outsider→ninguna (tooltip "conecta wallet con rol").

### Semáforo (mapeo único, usar en grafo + tabla)

| Color | Condición (`NodeView`) | Significado demo |
|---|---|---|
| 🟢 | `Released` | cobrado, cerrado |
| 🟢 | `Approved` | listo para liberar |
| 🟡 | `Funded` o (`Draft` con `funded>0`) o `blocked` por deps | plata parcial o esperando padres: **no empezar extra** |
| 🔴 | `Draft` con `funded==0` | sin respaldo: **no trabajar** |
| ⚪ | `Cancelled` | anulado |

## 4. P2 — Wizard proponer adenda (modal en P1, admin)

Pasos: 1) editar montos/fechas/deps por nodo (+ crear nodo) → 2) `preview_impact` (muestra
`delta`, `required_funding`, `affected`, deadline máx) → 3) confirmar con rationale (meta off-chain)
→ `create_amendment` → toast + redirect a P3. Si `preview` falla, mostrar error 04 inline (ej. ciclo).

## 5. P3 — Adenda pendiente (la pantalla multiparte)

```
┌ Adenda #1 · v1→v2 ── +$2,000 ── rationale: "Módulo reportes PDF" ─────────┐
│ Firmas 3/4 ████████░░ [Cliente✓] [Datos✓] [Diseño✓] [Auditoría…]          │
│ Fondeo $1,500/$2,000 ██████░░░░ [Fondear $500 restantes] (solo funder)    │
│ Impacto: $11,500→$13,500 · deadline +2sem · afecta #1,#2,#3               │
│ [Firmar como Auditoría] (si soy firmante pendiente) · [Copiar link]       │
└───────────────────────────────────────────────────────────────────────────┘
```

- Datos: lectura directa `Amendment(pid,aid)` (storage, sin endpoint view — binding expone tipos;
  si el binding no exporta getters de storage, agregar `get_amendment` view al contrato: 5 líneas + test).
- Tras `sign/fund → true`: confetti + toast `VersionActivated` + invalidar queries + volver a P1.
- `[Copiar link]`: URL P3 para coordinar firmantes por chat (sin notificaciones push en v1).

## 6. P4 — Setup génesis + P5 acciones sueltas

- Setup: 1) `create_project` (yo = admin, input funder) → 2) añadir N nodos (form con deps,
  validación local de ciclo vía preview) → 3) guía "pide al funder fondear" (link P1 + `fund_node`
  si yo también soy funder en demo). Progreso persistido en meta hasta aprobar todo.
- Nodo detalle: drawer lateral (no ruta): meta editable (título, descripción, evidencias URIs),
  historial de eventos del nodo (filtro RPC por pid), botones Aprobar/Liberar.
- Cancelar: botón danger en P1 (admin) → modal con consecuencias exactas (cuánto se paga vs
  reembolsa, pre-calculado del dashboard) → `cancel_project` → estado terminal visible.

## 7. Roles, wallet y demo

- `RoleBadge`: compara `address` con `admin/funder/payees` del proyecto: `Admin|Funder|Proveedor|Externo`.
- Gating: botones de mutación ocultos o disabled con tooltip según rol + `useRole`; las lecturas
  siempre visibles (juran sin wallet).
- `ActorSwitcher` (solo `import.meta.env.DEV`): chips Cliente/AndesTech/Datos/… que explican
  "conecta esta wallet para actuar como X" — NO suplanta firmas; cada firma es Freighter real.
- Demo 3 min: 4 perfiles o 1 wallet con cuentas pre-fondeadas + guion 07 (cambio de cuenta = cambio de actor).

## 8. Realtime y errores

- `useDashboard`: react-query `refetchInterval: 8000` + `invalidateQueries` tras cada mutación.
  Suficiente para demo; sin websockets.
- Watcher push (W5): `getEvents` filtro SAC `to=C_adenda + to_muxed_id` → toast "depósito detectado".
  Implementar solo tras bump SDK (§9); mientras tanto, oculto tras flag.
- Errores: `adenda-client` parsea `Err(u32)` → `ADENDA_ERRORS` → toast con `msg + action` (04 §4).
  Nunca mostrar códigos crudos al usuario (código en console + zona colapsable "detalle técnico").

## 9. ✅ Bump SDK 17.4.0 (resuelto 2026-11-29, W5 desbloqueado)

`apps/app-lib` bumpeado `^16.1.0 → ^17.4.0`: `encodeMuxedContractAddress`,
`isValidMuxedContract` y `Address.fromString(W…)` verificados con round-trip real.
Única rotura: `wallet.ts fetchBalances` (XDR 17 usa uniones discriminadas por `.type`
y `balance: bigint`) — corregida. `pnpm build` verde.
Notas: instalar con `pnpm install --link-workspace-packages` si pnpm 10 intenta resolver
`app-lib` desde el registry; los clientes generados siguen en SDK 16 (aislados, frontera
por strings base64 — sin objetos XDR vivos cruzando, verificado en `signAndSend`).
W5 (push+claim) ya implementable; `claim_push_deposit` on-chain pendiente de codificar.

## 10. Alcance mínimo demo (orden de construcción)

1. P1 lectura (KPIs + tabla + semáforo) + `ActorSwitcher` — sin esto no hay video.
2. P2 wizard + P3 firmar/fondear — la historia v1→v2.
3. `DagGraph` SVG — el diferenciador visual.
4. P4 setup + P5 drawer/cancelar — completitud.
5. Meta off-chain + export/import — persistencia demo.
6. W5 + `claim_push_deposit` — desbloqueado; fuera del video demo (pull cubre la historia).
