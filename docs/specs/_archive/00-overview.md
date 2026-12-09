# 00 · Visión general — Adenda

**Estado:** propuesta para revisión · **Fecha:** 2026-11-29 ·
Puerta de entrada: idea, funcionalidad, alcance y principios. Detalle técnico en `01–07`.

## 1. Idea

**Adenda** gestiona compromisos financieros y modificaciones contractuales (*adendas*) multiparte
para proyectos con subcontratistas. Cada versión vincula los cambios de alcance con los entregables
afectados, sus costos, plazos y firmantes requeridos. Soroban valida las dependencias y activa la
adenda en una sola transacción atómica únicamente cuando están todas las firmas y los depósitos
necesarios.

Sobre ese grafo vivo, el contrato permite ejecutar pagos divididos en lote hacia los proveedores
aprobados, liberar tramos proporcionales por avance, y liquidar o reembolsar saldos automáticamente
en caso de cancelación, asegurando que cada obligación tenga respaldo financiero verificable antes
de ejecutarse.

A nivel técnico, combina el motor de versionado y reglas atómicas en Soroban con custodia
(ver decisión abierta en `01`: Bell / Trustless Work / híbrido) y direcciones multiplexadas
(`W…`, Bell, Protocolo 30, CAP-84) para conciliar depósitos por adenda dentro de una arquitectura
compartida.

## 2. Historia de referencia (AndesTech, canónica)

Proyecto "Portal Minero": Datos ($4,000) → Diseño UI ($3,000) → Auditoría ($3,000),
más Redacción ($1,500) independiente. Presupuesto v1: $11,500, 100 % fondeado.

El cliente pide reportes PDF: Adenda v2 (+$1,000 Datos, +$600 Diseño, +$400 Auditoría, +2 semanas).
Firman los 3 afectados + el fondeador (Redacción no firma: no la toca); el cliente deposita $2,000;
una sola transacción activa la v2 ($13,500). Los nodos tocados pierden aprobación y se re-aprueban
en orden DAG antes de cobrar en lote.

Tablero funded/unfunded a mitad de la adenda (función 7 en acción):

- Presupuesto comprometido: $13,500 · Cobertura: 83 % · En riesgo: 3 nodos.
- Datos/Diseño/Auditoría en 🟡 (base fondeada + delta pendiente): *no empezar el extra*.
- Redacción en 🟢 (fondeada 100 %, no tocada): *lista para operar*.

En un Excel o escrow normal solo ves una bolsa de dinero. Aquí el subcontratista ve su nodo en
amarillo/rojo y sabe que el dinero de esa adenda aún no existe en el contrato.

## 3. Funcionalidad (inventario 1–15)

| Capa | Funciones | Responsable técnico |
|---|---|---|
| Núcleo diferencial (grafo + adendas) | 1. Dependencias (DAG) · 2. Adenda muta N nodos · 3. Impacto presupuestario/plazos · 4. Firmas de afectados + fondeador · 5. Ejecución atómica · 6. Historial versionado · 7. Tablero funded/unfunded | Contrato propio `adenda` en Soroban + frontend |
| Operación multiparte y cierre | 12. Pago dividido en lote · 15. Liquidación + devolución por cancelación | Contrato propio (settlement) |
| Custodia y tramos | 8. Reserva de fondos · 9. Liberación por hitos · 10. Conciliación de depósitos · 11+14. Tramos proporcionales | Custodia (decisión `01 §0`) + Bell CAP-84 |
| Fuera de alcance v1 | 11 (crudo). Adelantos sin entregable · 13. Tribunales de disputa con quórum | Ver §4 |

## 4. Alcance v1: qué entra, qué no, y por qué

**Entra:** 1–10, 12, 14 (vía tramos, 03 W6), 15.

**No entra 11-crudo (adelantos sin entregable).** Sobre dinero adelantado, en blockchain no queda
ninguna garantía: una vez que los USDC salen a la wallet del proveedor, puede gastarlos y
desaparecer. Los resguardos reales (retener 70–80 %, adelanto contra micro-entregable, colateral
del proveedor) complican el sistema y casi ninguna MYPE acepta fianzas. Quitarlos de v1 ahorra un
riesgo financiero enorme; el caso legítimo se cubre con tramos proporcionales (función 14).

**No entra 13 (tribunales de disputa).** Firmas de adenda y votos de disputa resuelven momentos
opuestos, aunque ambos usen firmas en Stellar:

| | Firmas de adenda (preventivo) | Voto de disputa (correctivo) |
|---|---|---|
| Cuándo | Antes de cambiar el contrato o meter dinero | Después: el dinero ya está atrapado en escrow |
| Problema | Evita cambios impuestos sin permiso | Rompe el empate proveedor-vs-empresa |
| Regla | Unanimidad de afectados (uno falta ⇒ sigue v1) | Mayoría con árbitro neutral (2 de 3) |

Programarlo ahora exige rol árbitro, congelamientos, evidencias y desempate: alarga el desarrollo
y enreda la demo. Si la custodia elegida es Trustless Work, su rol *Dispute Resolver* ya cubre el
caso en producción; si es Bell pura, las disputas van a v2.

## 5. Principios

1. **Atomicidad o nada:** sin firmas completas + fondeo total, el grafo no se mueve.
2. **On-chain manda:** montos, estados y firmas viven en Soroban; lo off-chain es decorativo.
3. **Determinismo en dinero:** grafo, sumas y firmas son código exacto (Rust/TS), nunca un modelo
   probabilístico. IA solo como copiloto de entrada en la UI (autocompletar la propuesta desde
   lenguaje natural), opcional y fuera del camino crítico.
4. **El tablero es el producto:** un proveedor debe saber en 5 segundos si su trabajo está respaldado.
