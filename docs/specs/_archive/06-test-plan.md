# 06 · Plan de pruebas — Adenda v1

**Estado:** propuesta para revisión · **Fecha:** 2026-11-29.
Depende de: `01–05`. Contrato: 17 tests verdes (`cargo test --manifest-path apps/contracts/adenda/Cargo.toml`).

## 1. Contrato Soroban (Rust, `cargo test`)

### 1.1 Cubierto hoy (17)

| Área | Tests | Qué prueban |
|---|---|---|
| DAG | 3 | dep inexistente, ciclo por adenda, bloqueo hasta aprobar deps |
| Adenda | 5 | atomicidad sin firma, atomicidad sin fondeo, no-afectado no firma, doble firma/fondeo tardío, preview == ejecución |
| Settlement | 2 | release exige approval+fondeo, cancel liquida+reembolsa |
| Fondeo (02 §4/§8) | 7 | génesis→approve→release, parcial→total, overfunding/extraño/released, overfunding adenda sin residuo, approve rechaza Draft, deadline pasado, payee inmutable |

### 1.2 Faltante — implementar con cada feature (orden)

| # | Tests | Al implementar |
|---|---|---|
| T1 | `claim_push_deposit` acredita con balance suficiente; revierte sin balance; respeta cap | W5 Bell on-chain |
| T2 | Pull real: `transfer_from` mueve USDC mock (token mock SAC) en `fund_*`; `release/cancel` transfieren exacto | Bell transfers 01 §5 |
| T3 | `get_amendment` view (si se agrega, 05 §5) | P3 frontend |
| T4 | Tranches: define Σ≠10000 rechaza; release parcial; cancel con tramos mixtos | W6 (fuera v1-core) |
| T5 | Fuzz ligero: N=50 nodos, adenda toca 20, coverage/impact consistentes | robustez pre-testnet |
| T6 | `preview` no escribe (comparar storage hash antes/después) | invariante lectura |

Comando único: `cargo test --manifest-path apps/contracts/adenda/Cargo.toml` (< 60 s).
Sinforking de red: todo con mocks/RPC simulado del SDK.

## 2. Frontend (hoy: sin runner)

### 2.1 Unitarias lib — agregar `vitest` a `apps/app` (alcance mínimo)

```sh
pnpm --dir apps/app add -D vitest  # + script "test": "vitest run"
```

| Archivo | Tests |
|---|---|
| `lib/adenda-format.ts` | stroops→USDC (7 dec), truncado Address, fechas |
| `lib/adenda-errors.ts` | los 15 códigos mapean + fallback desconocido |
| `lib/adenda-graph.ts` | layout capas: cadena 1→2→3 en x creciente; independiente en capa 0; ciclo → throw |
| `lib/adenda-meta.ts` | round-trip localStorage, export/import JSON, conflicto → on-chain manda |

No testear componentes presentacionales en v1 (costo > valor pre-demo).

### 2.2 E2E Playwright (`apps/e2e`, ya existe)

Flujos (mock wallet o keypair de test; red local con contrato desplegado):

1. Setup génesis: crear proyecto + 4 nodos + fondear + aprobar → KPIs 100 %.
2. Adenda feliz: proponer → firmar 4/4 (rotar identidades) → fondear → `v2` visible + confetti.
3. Atomicidad visible: firmar 3/4 → assert sigue `v1`; fondear parcial → assert sigue `v1`.
4. Release: aprobar en orden → liberar → balances payees +$X (leer cuenta).
5. Cancel: proyecto a medias → cancelar → reembolso funder exacto.

Nota: `apps/e2e` pinea SDK `^16.4.1` propio: pull-flows no necesitan bump; bumpear solo si e2e toca `W…`.

## 3. Manual — checklist pre-demo (red local → testnet)

Local (`pnpm build:adenda`, red `local`): seed 07 §1 → recorrer W1–W4 en UI → verificar USDC reales
en las 4 payees → cancelar un 2do proyecto y verificar reembolso exacto.
Testnet: desplegar contrato + USDC SAC de testnet → friendbot a las 5 identidades → repetir W2
completo (firma multiparte real, 2 browsers o 2 perfiles) → grabar.

Criterio de salida v1: 17 + T1–T3 verdes, e2e 1–4 verdes en local, W2 manual verde en testnet.
T4–T6 y e2e 5: nice-to-have (T4 es W6, fuera de v1-core).
