# 07 · Guion demo 3 min — Adenda v1 (historia AndesTech)

**Estado:** propuesta para revisión · **Fecha:** 2026-11-29. Idioma video: español.
Red: testnet (contrato + USDC SAC desplegados) con las 5 identidades fondeadas vía friendbot;
fallback: red local si testnet falla (ver §4).

## 1. Setup pre-grabación (no va en el video)

1. `pnpm build:adenda` con `STELLAR_NETWORK=testnet` (o `local` en fallback); anotar contract ID.
2. 5 identidades: `cliente` (funder), `pm` (admin/AndesTech), `datos`, `diseno`, `auditoria`
   (+ `redaccion` opcional). Fondear XLM (fees) + USDC testnet al `cliente`.
3. Seed con script TS (`apps/scripts/chain/seed-andes.ts`, a escribir con el cliente generado):
   `create_project` → 4 `add_node` (Datos $4k → Diseño $3k → Auditoría $3k, Redacción $1.5k indep.)
   → `fund_node` ×4 → `approve_node` ×4. Verificar dashboard: cobertura 100 %, v1.
4. Preparar 2 perfiles de navegador (A: pm+cliente, B: proveedores) con Freighter conectada
   y la cuenta correspondiente importada en cada uno.
5. Pestañas abiertas: P1 dashboard, explorador de transacciones (contract ID filtrado).

## 2. Guion (180 s)

| T | Pantalla | Acción | Narración (≈) |
|---|---|---|---|
| 0:00 | Título + problema | — | "Los cambios de alcance se pactan por chat y el dinero por Excel. Cuando hay subcontratistas, nadie sabe qué está respaldado. Adenda lo pone on-chain." |
| 0:20 | P1 tablero v1 | mostrar KPIs + grafo verde | "Portal Minero: 4 entregables, $11,500, 100 % fondeado. Cada nodo sabe si su plata existe." |
| 0:40 | P2 wizard (perfil A, pm) | cargar +$1k/+$600/+$400 y +2 sem → `preview_impact` | "El cliente pide reportes PDF. La adenda toca 3 nodos a la vez; antes de firmar vemos el impacto: +$2,000 y 2 semanas." |
| 1:05 | P3 pendiente | crear → tarjeta 0/4, $0/$2k | "Se crea la Adenda 1. Redacción no aparece: no la toca, no firma." |
| 1:20 | P3 firmas (alternar A/B) | firmar datos, diseño, auditoría (3/4) | "Firman los afectados… pero el grafo sigue en v1." |
| 1:40 | P3 firma + fondeo (A) | firma cliente (4/4) → sigue v1; `fund $2,000` → **true** | "Con las firmas completas sigue en v1: falta el dinero. El cliente fondea… y en una sola transacción: v2." |
| 2:05 | P1 tablero v2 | confetti + nodos 🟡 Funded, cobertura 100 %, v2 | "Atomicidad: o entra todo —montos, fechas, firmas, fondeo— o no entra nada." |
| 2:25 | P1 aprobar+liberar (A) | aprobar 1→2→3, `release_batch` | "Re-aprobación en orden del grafo y pago en lote a cada proveedor." |
| 2:45 | Balances + cierre | mostrar USDC en wallets + explorador tx | "Cada dólar rastreable en Stellar. Adenda: cambios sin respaldo, nunca más." |

## 3. Reglas de grabación

- Una sola toma por escena; cortes solo entre escenas. Si una tx falla en vivo: decirlo
  ("esto es testnet real"), reintentar una vez; al 2do fallo, cortar al backup (§4).
- Nunca mostrar seed phrases; tapar QR de Freighter si aparece.
- Ritmo: clicks pausados (1 s entre firma y firma para que se lea el progreso N/M).

## 4. Backups

- Plan B red: red local con el mismo seed (más rápida, cero friendbot); decir "demo en local".
- Plan B video: grabar W2 completo la noche anterior sin audio y tener el mp4 listo para
  intercalar si testnet cae durante la toma final.
- Plan B interactivo (demo en vivo a jurado): tener 2do proyecto en v1 virgen para repetir
  W2 con el jurado como firmante (QR a P3 + wallet del jurado).
