# 06 · Plan de pruebas — Adenda v1

**Estado:** cobertura verificada en `main` el 2026-11-30. Depende de las specs `01–05`.

## 1. Contrato Soroban (Rust, `cargo test`)

### 1.1 Cobertura integrada en `main`

La suite registrada ejecuta **14 pruebas**. El [PR #2](https://github.com/Alsnj20/Adenda/pull/2) agregó cuatro casos en [`test_propagation.rs`](../../apps/contracts/adenda/src/tests/test_propagation.rs).

| Área | Pruebas | Cobertura |
|---|---:|---|
| DAG | 3 | Dependencia inexistente, ciclo introducido por una adenda y aprobación en orden de dependencias. |
| Adenda | 5 | Activación condicionada a firmas y fondeo, firmantes afectados, doble firma, fondeo tardío y consistencia entre la simulación y la ejecución. |
| Liquidación | 2 | Pago condicionado a aprobación y fondeo, y cálculo del reembolso al cancelar. |
| Propagación y firmantes | 4 | Convergencia de ramas, independencia del orden de cambios, deduplicación de cuentas y rechazo de nodos afectados inexistentes. |

- **DAG-01.** Un nodo alcanzado por dos rutas se incluye una vez. Tres cambios simultáneos producen el mismo conjunto de afectados en los seis órdenes posibles.
- **DAG-02.** El financiador y los proveedores afectados directa o indirectamente se incluyen una vez por cuenta, incluso si una cuenta cumple varios roles. Un nodo afectado inexistente interrumpe el cálculo con un error.

El archivo `test_funding.rs` contiene siete casos de fondeo que aún quedan fuera del módulo de pruebas registrado en `main`.

### 1.2 Ejecución

Desde la raíz de `Adenda`:

```sh
cargo +stable test --locked --manifest-path apps/contracts/adenda/Cargo.toml
cargo +stable test --locked --manifest-path apps/contracts/adenda/Cargo.toml test_propagation
```

El primer comando ejecuta toda la suite registrada. El segundo filtra las pruebas de propagación. También se puede filtrar por el nombre de un caso. El SDK ejecuta las pruebas en memoria, sin Docker, billetera ni un RPC externo.

### 1.3 Bóveda Bell (pendiente de integración)

El [PR #1](https://github.com/Alsnj20/Adenda/pull/1) depende de `feat/bell-hardened-demo`. En su commit `a635043` se verificaron **35 pruebas aprobadas y una ignorada**. Los resultados de bóveda corresponden a esa rama.

| Caso | Resultado verificado |
|---|---|
| BEL-03 | La acreditación requiere autorización del administrador de plataforma. Con autorización del administrador del proyecto o del financiador, se rechaza y el estado se conserva. |
| BEL-04 | Liberar un pago y cancelar un proyecto conserva el fondeo de otro proyecto que usa el mismo token. |
| ATM-02 | Si falla la segunda transferencia de un lote, se revierten el primer pago y los cambios de estado. |
| FIN-01 | Al cancelar con 1 200 unidades acreditadas, se devuelven 1 000 y quedan 200 en la bóveda. El caso queda ignorado en la suite normal hasta corregir el reembolso. |

En la rama del PR, ejecutar `test_bell_vault` como filtro para las pruebas de bóveda. Para reproducir FIN-01:

```sh
cargo +stable test --locked --manifest-path apps/contracts/adenda/Cargo.toml fin_01 -- --ignored
```

### 1.4 Casos del plan por feature

| # | Tests | Al implementar |
|---|---|---|
| T1 | `claim_push_deposit` acredita con balance suficiente; revierte sin balance; respeta cap | W5 Bell on-chain |
| T2 | Pull real: `transfer_from` mueve USDC mock (token mock SAC) en `fund_*`; `release/cancel` transfieren exacto | Bell transfers 01 §5 |
| T3 | `get_amendment` view (si se agrega, 05 §5) | P3 frontend |
| T4 | Tranches: define Σ≠10000 rechaza; release parcial; cancel con tramos mixtos | W6 (fuera v1-core) |
| T5 | Fuzz ligero: N=50 nodos, adenda toca 20, coverage/impact consistentes | robustez pre-testnet |
| T6 | `preview` no escribe (comparar storage hash antes/después) | invariante lectura |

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

Criterio de salida v1: suite contractual completa, incluidos T1–T3 y los siete casos de fondeo, e2e 1–4 verdes en local y W2 manual verde en testnet.
T4–T6 y e2e 5: nice-to-have (T4 es W6, fuera de v1-core).
