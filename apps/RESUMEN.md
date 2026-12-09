# Adenda — Resumen Ejecutivo de Arquitectura y Avances

## 1. Resumen general

- **Nueva rama limpia**: trabajo aislado sobre una rama dedicada tras depurar archivos residuales del scaffold inicial.
- **Código modular y sin comentarios**: separación clara por dominios (`contracts/`, `api/`, `app/`, `scripts/`), eliminando comentarios redundantes en favor de código autoexplicativo y tipado estricto.
- **Arquitectura híbrida Contract-First + PostgreSQL**:
  - **Soroban (on-chain)** actúa como única fuente de verdad financiera, de estados del DAG, firmas y liquidación (USDC en mainnet; XLM vía SAC en testnet).
  - **PostgreSQL (off-chain)** persiste metadatos legibles, bitácoras de disputas, depósitos CAP-84 y trazabilidad documental anclada por hash criptográfico.

---

## 2. Qué se hizo en Backend (`apps/api` + Docker)

- **Infraestructura Docker**: stack reproducible en `apps/docker-compose.yml` con **PostgreSQL 17** (puerto `5439`) y **pgAdmin** (`http://localhost:5050`).
- **Esquema relacional 3NF**: migraciones SQL normalizadas para proyectos, nodos, adendas, disputas, depósitos Bell y cursor de indexación.
- **Cliente nativo `Bun.sql`**: servidor HTTP ligero en Bun con consultas parametrizadas y pool nativo sin ORM pesado.
- **Verificación SHA-256 (`meta_hash` / `evidence_hash`)**: serialización determinista (`canonicalJson` con llaves ordenadas) para garantizar integridad 1-a-1 entre los metadatos en Postgres y los hashes almacenados on-chain.
- **Trazabilidad Bell Protocol**: tablas `bell_deposits` y `relayer_cursor` para registrar depósitos entrantes hacia direcciones muxed `W…` y su estado (`detected`, `claimed`, `failed`).
- **Generador PDF 1.4 verificado contra Soroban RPC**: endpoint `/api/projects/:pid/report.pdf` que consulta el estado real del contrato en Soroban RPC y emite un reporte ejecutivo auditable en PDF 1.4 puro.

---

## 3. Qué se hizo en Contratos (`apps/contracts/adenda`)

 - **Bell Protocol 30 / CAP-84 (`W…`)**: soporte de fondeo push mediante direcciones de contrato multiplexadas `W(project_id, amendment_id)` y acreditación controlada por el operador (`claim_node_deposit_receipt` / `claim_amendment_deposit_receipt` / `refund_deposit_receipt`).
- **Contabilidad estricta por proyecto (`ProjectAllocated`)**: aislamiento del saldo asignado por proyecto dentro de la bóveda compartida del contrato, evitando fugas entre proyectos (`ProjectUnderfunded #409`).
- **Seguridad en ciclo de vida de adendas**:
  - Control de adenda única activa (`pending_amendment_id`, error `#308`) y anclaje a versión base (`base_version`).
  - Cancelación limpia con reembolso automático mediante `cancel_amendment`.
- **Bloqueo de alcance génesis (`GenesisLocked #309`)**: una vez ejecutada la primera adenda, `add_node` queda bloqueado y todo cambio futuro exige consenso vía adenda.
- **Protección contra cancelación unilateral en conflicto (`ActiveDeliveryOrDispute #408`)**: impide cancelar 2-de-2 mientras existan entregas en revisión o disputas abiertas, delegando la resolución al Árbitro.
- **Anclas criptográficas on-chain**: campos `meta_hash` (proyectos, nodos, adendas) y `evidence_hash` (entregas y disputas) como `Option<BytesN<32>>`.
- **Timelock optimista de 7 días + disputas**: flujo completo `submit_delivery` → ventana de revisión de 7 días (`604_800s`) → `finalize_delivery` (auto-aprobación permissionless) o `dispute_node` → `resolve_dispute` por el Árbitro.
- **Separación de roles + `arbiter`**: distinción explícita entre `platform_admin`, `admin` (PM), `funder` (Cliente), `payee` (Proveedor) y `arbiter` neutral opcional.
- **Microcomisión on-chain (`0.30%` a `treasury`)**: parámetro configurable `fee_bps` en `__constructor` (tope máximo `500` bps = 5%, error `#411`), deducido automáticamente en `release_batch` y reportado en el evento `BatchReleased`.
- **Modos de pago (`PayoutMode`)**:
  - `ByDeliverable`: cada entregable aprobado puede cobrarse de forma independiente.
  - `AllOrNothing`: exige el 100% de los entregables activos aprobados antes de liberar cualquier pago (error `AllDeliverablesRequired #410`).
