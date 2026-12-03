# Endpoints pendientes y decisiones de arquitectura (Adenda Frontend)

Registro de los endpoints de backend/off-chain (y alcances de contrato) necesarios para llevar las nuevas pantallas de `adenda-flujos.pen` de persistencia local/derivada a producción completa.

> **Estado actual del stack existente (ya integrado):**
> - Soroban ABI (24 funciones en `apps/HANDOFF.md`), incluyendo `create_project`, `add_node`, `approve_node`, `submit_delivery`, `finalize_delivery`, `dispute_node`, `resolve_dispute`, `create_amendment`, `sign_amendment`, `cancel_amendment`, `release_batch` y **`cancel_project`** (única operación de cierre; **no** se implementó `pause_project`).
> - PostgreSQL REST API (`apps/HANDOFF.md`): `/api/projects`, `/api/projects/:pid/bundle`, `/api/projects/:pid/meta`, `/api/projects/:pid/nodes/:nid`, `/api/projects/:pid/amendments/:aid`, `/api/projects/:pid/nodes/:nid/disputes`, `/api/projects/:pid/deposits` y `/api/projects/:pid/report.pdf`.

---

## 1. Identidad, Auth y Perfil de Usuario

| Endpoint propuesto | Pantallas que lo consumen | Comportamiento actual en frontend | Decisión pendiente |
|---|---|---|---|
| `POST /api/auth/nonce` + `POST /api/auth/verify` (SIWS / SEP-10) | `/auth`, `/configuracion` | Conexión directa por wallet (Freighter / WalletsKit / Testnet Keyring) + lectura pública sin sesión de servidor. | **Decidir si habrá sesión autenticada por firma de wallet (SEP-10 / JWT)** o si el acceso seguirá siendo 100% wallet-first sin sesiones backend. Si se adopta SEP-10, definir duración del token y si restringe `PUT/POST` de metadatos en `apps/api`. |
| `GET /api/profile` · `PUT /api/profile` | `/auth` (pestaña Crear cuenta), `/configuracion`, `/overview`, `/cliente`, `/subcontratista` | Nombre, correo y rol predeterminado se guardan en `localStorage` (`adenda:perspectiva:perfil`). | **Definir clave primaria del perfil** (por dirección Stellar `G…` única vs cuenta multi-wallet con correo) y si el nombre visible del perfil debe sustituir las etiquetas por defecto en Squads y tableros. |

---

## 2. Directorio de Squads (Contactos y Equipos)

| Endpoint propuesto | Pantallas que lo consumen | Comportamiento actual en frontend | Decisión pendiente |
|---|---|---|---|
| `GET /api/squads` · `POST /api/squads` · `DELETE /api/squads/:id` | `/squads`, `/setup`, `/registro` | Se autogenera el directorio desde direcciones on-chain (`admin`, `funder`, `payee`, `arbiter`) de los proyectos existentes + contactos extra en `localStorage` (`adenda:perspectiva:squads`). | **Decidir el alcance del directorio:** personal por wallet (`owner_address`) o compartido por organización/empresa. También definir si se validan cuentas Stellar activas en Horizon/RPC al crear un contacto. |
| `GET /api/projects/:pid/access-requests` · `POST /api/projects/:pid/access-requests` | `/overview` (panel Pendientes) | Hoy `Pendientes` muestra únicamente acciones reales on-chain (adendas sin ejecutar y lotes aprobados por liberar). | **Decidir si existirá un flujo de invitación / solicitud de ingreso off-chain** (enlaces de invitación a clientes o proveedores antes de firmar) o si el acceso a proyectos sigue siendo por enlace directo + rol on-chain. |

---

## 3. Retiros Off-Ramp y Destinos Bancarios

| Endpoint propuesto | Pantallas que lo consumen | Comportamiento actual en frontend | Decisión pendiente |
|---|---|---|---|
| `GET /api/payout-destinations` · `POST /api/payout-destinations` · `DELETE /api/payout-destinations/:id` | `/configuracion`, `/tesoreria`, `/subcontratista/cobros` | Los destinos (banco, billetera, MoneyGram) se almacenan en `localStorage` (`adenda:perspectiva:destinos`). | **Definir requisitos de privacidad/cifrado (PII)** antes de guardar cuentas bancarias o teléfonos en PostgreSQL, o si esta información debe delegarse íntegramente al anchor SEP-24 (sin almacenar cuentas bancarias en Adenda). |
| `POST /api/withdrawals` · `GET /api/withdrawals` (o flujo SEP-24) | `/tesoreria`, `/subcontratista/cobros` | El formulario registra una solicitud local (`adenda:perspectiva:retiros`) y explica que falta integración off-ramp. Los cobros on-chain USDC usan `release_batch` real. | **Elegir el mecanismo de salida fiat:** (A) Integración **SEP-24** oficial con anchor Stellar (ej. MoneyGram Access / anchor local en Perú), o (B) Registro manual de solicitud de transferencia con comprobante administrativo en PostgreSQL. |

---

## 4. Notificaciones, Avisos y Archivado Visual

| Endpoint propuesto | Pantallas que lo consumen | Comportamiento actual en frontend | Decisión pendiente |
|---|---|---|---|
| `GET /api/notifications/preferences` · `PUT /api/notifications/preferences` | `/configuracion` | Preferencias (`depositos`, `cambios`, `recordatorios`) persistidas en `localStorage` (`adenda:perspectiva:avisos`). | **Elegir canales de notificación** (correo transaccional, webhook/Telegram o solo centro de avisos in-app) y qué servicio disparará alertas al detectar eventos Soroban / depósitos Bell. |
| `GET /api/activity` (o extensión de `/api/projects/:pid/bundle`) | `/overview`, `/cliente`, `/subcontratista`, `/p/:pid/dinero` | La actividad y movimientos se derivan de los nodos on-chain, `disputes` del bundle y `GET /api/projects/:pid/deposits`. | **Decidir si se agrega un feed indexado de eventos on-chain** (`BatchReleased`, `AmendmentSigned`, `DeliverySubmitted`) en PostgreSQL para mostrar fechas exactas y hashes de cada pago/firma sin escanear ledgers desde el navegador. |
| `PUT /api/projects/:pid/archive` (preferencia por usuario) | `/configuracion`, `/overview` | El archivado oculta el proyecto en el Overview mediante `localStorage` (`adenda:perspectiva:archivados`) sin alterar el contrato. | **Confirmar si el archivado es por usuario** (ocultar vista) o a nivel proyecto en `projects.archived_at` en PostgreSQL. |

---

## 5. Hitos / Sub-checklists por Entregable

| Endpoint propuesto | Pantallas que lo consumen | Comportamiento actual en frontend | Decisión pendiente |
|---|---|---|---|
| Extensión de `PUT /api/projects/:pid/nodes/:nid` con `checklist?: { label: string; done: boolean }[]` | `/p/:pid/hitos`, `/subcontratista/entregables` | Muestra metadatos actuales (`title`, `description`, `evidenceURIs`) y bitácora `disputes` del bundle, y permite `submit_delivery` / `approve_node` reales. | **Decidir si el checklist interno de cada entregable forma parte del `meta_hash` on-chain** (inmutable por versión) o si es metadata operativa editable off-chain en Postgres sin re-hashear el contrato. |

---

## 6. Decisión explícita de Contrato (NO pendiente)

- **`pause_project` descartado por alcance:** Las referencias de Pencil mostraban un botón "Pausar", pero por instrucción explícita y alineación con el contrato Soroban vigente (`apps/HANDOFF.md`), **solo se considera `cancel_project`** (2-de-2 entre Admin y Fondeador, o por Árbitro si hay entregas/disputas activas). Si en el futuro se quisiera pausar proyectos, requeriría nueva función y estado `Paused` en el contrato Rust antes de exponerlo en UI.
