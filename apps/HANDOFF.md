# Adenda — Frontend & Backend Handoff Reference

## 1. Local Stack Quickstart

```bash
# 1. Full backend (postgres -> migrate -> api :3001 + bell-relayer)
cd apps && docker compose up -d --build postgres migrate api bell-relayer

# 2. Frontend (:5173, on host for hot-reload)
pnpm --filter ./app dev
```

- **PostgreSQL**: `postgres://adenda:adenda@localhost:5439/adenda`
- **API Base URL**: `http://localhost:3001` (override via `PUBLIC_API_URL`)
- **pgAdmin** (`:5050`, `admin@adenda.local` / `adenda`): optional; the `latest
  image is flaky in some environments — the DB always answers directly on `:5439`.
- **Seeding testnet + Postgres** (requires `SEED_SECRET_KEY=S…` in env: API
  writes demand an ed25519 signature; without it the seed only touches the chain):
  - 4 demo projects: `SEED_SECRET_KEY=S… bun run apps/scripts/seed-production-demo.ts`
  - Custom DAG project:
    `SEED_SECRET_KEY=S… bun run apps/scripts/new-flow.ts --name "Mi Proyecto" --nodes "Backend:2000,Frontend:1500:1" --fund 3500`
  - Signature scheme: `x-adenda-account/timestamp/signature` over
    `canonicalJson({account, body, method, path, timestamp})`, 300s skew (see §3 Auth).
  - Note: `new-flow.ts` does not sign its writes yet (401s) — same
    `scripts/lib/seed-auth.ts` pattern still pending there.

---

## 2. Soroban Contract ABI (24 Functions)

Client wrapper: `apps/app/src/lib/adenda-client.ts`

### Write Endpoints (14)

| #   | Contract Function    | Parameters                                                                                                            | Returns                   | Auth                                                  |
| --- | -------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------- | ----------------------------------------------------- |
| 1   | `__constructor`      | `platform_admin: Address, usdc: Address, treasury: Address, fee_bps: u32`                                             | `()`                      | Deploy-time (`fee_bps <= 500`, e.g. `30` = 0.30%)     |
| 2   | `create_project`     | `admin: Address, funder: Address, arbiter: Option<Address>, payout_mode: PayoutMode, meta_hash: Option<BytesN<32>>`   | `u64` (`project_id`)      | `admin`                                               |
| 3   | `add_node`           | `project_id: u64, payee: Address, amount: i128, deadline: u64, dependencies: Vec<u64>, meta_hash: Option<BytesN<32>>` | `u64` (`node_id`)         | `project.admin` (genesis only)                        |
| 4   | `claim_node_deposit` | `project_id: u64, node_id: u64, amount: i128`                                                                         | `NodeStatus`              | `platform_admin`                                      |
| 5   | `approve_node`       | `project_id: u64, node_id: u64, approver: Address`                                                                    | `()`                      | `approver` (`funder` or `arbiter`)                    |
| 6   | `submit_delivery`    | `project_id: u64, node_id: u64, evidence_hash: Option<BytesN<32>>`                                                    | `u64` (`review_deadline`) | `node.payee`                                          |
| 7   | `finalize_delivery`  | `project_id: u64, node_id: u64`                                                                                       | `()`                      | Permissionless (after 7d window)                      |
| 8   | `dispute_node`       | `project_id: u64, node_id: u64, evidence_hash: Option<BytesN<32>>`                                                    | `()`                      | `project.funder` (within 7d window)                   |
| 9   | `resolve_dispute`    | `project_id: u64, node_id: u64, approve: bool`                                                                        | `NodeStatus`              | `project.arbiter`                                     |
| 10  | `create_amendment`   | `project_id: u64, changes: Vec<NodeChange>, meta_hash: Option<BytesN<32>>`                                            | `u64` (`amendment_id`)    | `project.admin`                                       |
| 11  | `sign_amendment`     | `project_id: u64, amendment_id: u64, signer: Address`                                                                 | `bool` (`executed`)       | `signer` (required signer)                            |
| 12  | `claim_push_deposit` | `project_id: u64, amendment_id: u64, amount: i128`                                                                    | `bool` (`executed`)       | `platform_admin`                                      |
| 13  | `cancel_amendment`   | `project_id: u64, amendment_id: u64, caller: Address`                                                                 | `i128` (`refunded`)       | `caller` (`admin`, `funder`, or `arbiter`)            |
| 14  | `release_batch`      | `project_id: u64, node_ids: Vec<u64>`                                                                                 | `()`                      | Permissionless                                        |
| 15  | `cancel_project`     | `project_id: u64, by_arbiter: bool`                                                                                   | `i128` (`refunded`)       | `arbiter` if `true`, else 2-of-2 (`admin` + `funder`) |

### Read-Only Views (9)

| #   | Contract Function       | Parameters                                  | Returns                                                                                             |
| --- | ----------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 16  | `preview_impact`        | `project_id: u64, changes: Vec<NodeChange>` | `AmendmentImpact`                                                                                   |
| 17  | `get_dashboard`         | `project_id: u64`                           | `ProjectDashboard` (`project_allocated`, `vault_balance`, `unallocated_vault`, `nodes: NodeView[]`) |
| 18  | `get_project`           | `project_id: u64`                           | `Project` (`payout_mode`, `pending_amendment_id`, `meta_hash`, `cancelled`, …)                      |
| 19  | `get_node`              | `project_id: u64, node_id: u64`             | `Node` (`dependencies`, `meta_hash`, `evidence_hash`, …)                                            |
| 20  | `get_version`           | `project_id: u64, version: u64`             | `ProjectVersion` (`version`, `budget`, `max_deadline`, `ledger`)                                    |
| 21  | `get_amendment`         | `project_id: u64, amendment_id: u64`        | `Amendment` (`base_version`, `changes`, `meta_hash`, …)                                             |
| 22  | `get_project_allocated` | `project_id: u64`                           | `i128`                                                                                              |
| 23  | `get_config`            | _(none)_                                    | `ContractConfig` (`platform_admin`, `usdc`, `treasury`, `fee_bps`)                                  |
| 24  | `get_project_count`     | _(none)_                                    | `u64`                                                                                               |

### `PayoutMode` Enum & `BatchReleased` Event

- **`PayoutMode`**: `ByDeliverable` (each approved node releases individually) |
  `AllOrNothing` (every active node must be `Approved` before any release)
- **`BatchReleased` event**:
  `{ project_id: u64 (topic), node_ids: Vec<u64>, total_amount: i128, fee_amount: i128 }`
  — deducts `fee_bps` (default `30` = 0.30%) to `config.treasury` on payout

### `NodeChange` Struct (Alphabetical ScVal Map Keys)

`amount: Option<i128>`, `deadline: Option<u64>`,
`dependencies: Option<Vec<u64>>`, `meta_hash: Option<BytesN<32>>`,
`payee: Option<Address>`, `target: Option<u64>`

### Contract Error Codes (25)

Mapped in `apps/app/src/lib/adenda-errors.ts`:

| Code  | Variant                   | Meaning                                                                         |
| ----- | ------------------------- | ------------------------------------------------------------------------------- |
| `101` | `ProjectNotFound`         | Unknown project ID                                                              |
| `102` | `NodeNotFound`            | Unknown node ID                                                                 |
| `103` | `AmendmentNotFound`       | Unknown amendment ID                                                            |
| `201` | `CycleDetected`           | DAG cycle detected                                                              |
| `202` | `DependencyNotFound`      | Dependency node does not exist                                                  |
| `203` | `DependencyNotApproved`   | Dependency not `Approved` or `Released`                                         |
| `301` | `NotRequiredSigner`       | Signer is not funder or affected payee                                          |
| `302` | `AlreadySigned`           | Signer already signed this amendment                                            |
| `303` | `AlreadyExecuted`         | Amendment already executed                                                      |
| `304` | `InvalidChange`           | Empty change, invalid target, or cancelled/released node                        |
| `305` | `Unauthorized`            | Caller not authorized                                                           |
| `306` | `InvalidAmount`           | Non-positive or overflowing amount                                              |
| `307` | `InvalidDeadline`         | Deadline in the past                                                            |
| `308` | `PendingAmendmentExists`  | Unexecuted amendment already pending on project                                 |
| `309` | `GenesisLocked`           | Genesis scope locked after first amendment                                      |
| `401` | `NotApprovable`           | Node not in an approvable/releasable state                                      |
| `402` | `Overfunding`             | Deposit exceeds remaining required funding                                      |
| `403` | `VaultUnderfunded`        | Contract USDC balance insufficient                                              |
| `405` | `ReviewWindowActive`      | 7-day review window has not elapsed                                             |
| `406` | `ReviewWindowExpired`     | 7-day review window already expired                                             |
| `407` | `NotDisputed`             | Node is not currently disputed                                                  |
| `408` | `ActiveDeliveryOrDispute` | Delivered/disputed node blocks 2-of-2 cancel (requires Arbiter)                 |
| `409` | `ProjectUnderfunded`      | Project lacks sufficient allocated vault balance                                |
| `410` | `AllDeliverablesRequired` | `AllOrNothing` project requires all active deliverables approved before release |
| `411` | `InvalidFeeBps`           | Configured `fee_bps` exceeds maximum allowed (`500` = 5%)                       |

---

## 3. PostgreSQL REST API (`http://localhost:3001/api`)

Postgres is the source of truth for off-chain metadata, dispute logs, and CAP-84
Bell deposits. Every metadata row stores a deterministic SHA-256
(`canonicalJson` with sorted keys) matching the on-chain `meta_hash` /
`evidence_hash`.

| Method & Path                                 | Request Body                                                                                       | Response                                                                                                               |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                             | —                                                                                                  | `{ ok: true, db: "postgres", projects: number }`                                                                       |
| `GET /api/projects`                           | —                                                                                                  | `{ projects: ProjectMeta[] }`                                                                                          |
| `GET /api/projects/:pid/bundle`               | —                                                                                                  | `{ version: 1, project: ProjectMeta \| null, nodes: NodeMeta[], amendments: AmendmentMeta[], disputes: DisputeLog[] }` |
| `PUT /api/projects/:pid/meta`                 | `{ name, client, description? }`                                                                   | `{ ok: true, project: ProjectMeta }`                                                                                   |
| `PUT /api/projects/:pid/nodes/:nid`           | `{ title, description?, evidenceURIs? }`                                                           | `{ ok: true, node: NodeMeta }`                                                                                         |
| `PUT /api/projects/:pid/amendments/:aid`      | `{ title, rationale? }`                                                                            | `{ ok: true, amendment: AmendmentMeta }`                                                                               |
| `POST /api/projects/:pid/nodes/:nid/disputes` | `{ actor, action: "deliver"\|"dispute"\|"resolve", note, evidenceUri? }`                           | `201 { ok: true, dispute: DisputeLog }`                                                                                |
| `GET /api/projects/:pid/deposits`             | —                                                                                                  | `{ deposits: BellDeposit[] }`                                                                                          |
| `POST /api/projects/:pid/deposits`            | `{ txHash, ledger, aid?, muxId, sender, amountStroops, status?: "detected"\|"claimed"\|"failed" }` | `201 { ok: true, deposit: BellDeposit }`                                                                               |
| `GET / POST /api/projects/:pid/report.pdf`    | Optional JSON `{ dashboard?, project?, muxedW?, contractId?, amendments? }`                        | `application/pdf` binary                                                                                               |

### Hash Verification Payloads (`sha256Hex` on `canonicalJson`)

- **Project `metaHash`**: `{ pid, name, client, description }`
- **Node `metaHash`**: `{ pid, nid, title, description, evidenceURIs }`
- **Amendment `metaHash`**: `{ pid, aid, title, rationale }`
- **Dispute / Delivery `evidenceHash`**:
  `{ pid, nid, actor, action, note, evidenceUri }`

### Auth (ed25519 wallet signatures on every write)

- `GET`/`HEAD`/`OPTIONS /api/*` are public. `POST`/`PUT` require headers:
- `x-adenda-account` (G… Stellar public key), `x-adenda-timestamp` (unix
  seconds),
- `x-adenda-signature` (base64 ed25519 over
  `canonicalJson({ account, body, method, path, timestamp })`;
- see `api/src/auth/wallet.ts:buildSignPayload`, skew allowance 300s).
- Verified actor is exposed as `c.get("actor")`. Failure shape (no leak, always
  ES):
- `401 { "error": { "message": "<una de WALLET_ERROR_MESSAGES>" } }`
- (`"Faltan las cabeceras…"`, `"Cuenta Stellar inválida…"`,
  `"Timestamp inválido…"`,
- `"Firma expirada: el timestamp supera los 300s permitidos"`,
  `"Firma de wallet inválida"`).
- Hermetic matrix: `api/src/test/auth-matrix.test.ts` (real Hono app + PGlite).

### Error shape contract

- `404 { "error": { "message": "No encontrado." } }` (unknown route, via
  `notFound`).
- `400 { "error": { "message": "<primer mensaje zod/validación, ES>" } }` (bad
  body/params).
- `500 { "error": { "message": "Error interno del servidor." } }` (unknown
  throw; server logs full error, client never sees internals).
- Covered by `api/src/test/error-shape.test.ts`.

### Bell relayer worker (`api/src/worker`, compose service `bell-relayer`)

- Loop: `pollOnce` (index new SAC `transfer` events → `bell_deposits` upsert by
  `tx_hash`)
- every `BELL_POLL_INTERVAL_MS` (default 15000ms), plus `reconcileOnce` every
  4th poll
- for `BELL_PARTIES` (`"pid:aid,…"`, `""` = all) against
  `fetchFundsLockedTotals`.
- Envs (see `api/.env.example`): `DATABASE_URL`, `SOROBAN_RPC_URL` (fallback
  soroban-testnet),
- `USDC_SAC` + `BELL_CONTRACT_ID` (required), `BELL_BATCH_LIMIT` (default 100),
- `BELL_POLL_INTERVAL_MS`, `BELL_PARTIES`. Run: `bun src/worker/index.ts`.
- Cursor: table `relayer_cursor`, key `bell:sac` → `last_ledger`; `pollOnce`
  advances it
- to the max seen ledger **only after successful writes** (failed upsert = no
  advance;
- covered by `api/src/test/deposits-idempotency.test.ts`: same tx twice = one
  row).
- Worker unit tests (fakes only, no network): `api/src/worker/worker.test.ts`.

### Compose services + ports (`apps/docker-compose.yml`, context `apps/`)

- `postgres` 17-alpine — `localhost:5439` (`adenda/adenda`, db `adenda`), volume
  `adenda_pg_data`.
- `pgadmin` — `localhost:5050` (`admin@adenda.local` / `adenda`).
- `migrate` (one-shot, `bun src/entries/migrate.ts`) — re-runs
  `api/migrations/001_init.sql`
- (`IF NOT EXISTS`, idempotent; covered by
  `api/src/test/migrate-idempotent.test.ts`).
- `api` — `localhost:3001`, `/api/health` healthcheck, waits for `migrate`
  success.
- `bell-relayer` (`bun src/worker/index.ts`) — waits for `migrate` success.
- Single image `adenda-api` (`api/Dockerfile`). Dev-only Postgres; prod =
  managed DB.

### Runbook

- Dev: `docker compose -f apps/docker-compose.yml up -d` (or
  `-f apps/docker-compose.yml`),
- then `pnpm --filter @adenda/api dev` (Hono `:3001`) and
  `pnpm --dir apps/app dev` (`:5173`).
- Migrate: `docker compose … run --rm migrate`, or
  `bun apps/api/src/entries/migrate.ts`
- with `DATABASE_URL` set. Rollback: restore from `pg_dump` backup (no
  down-migrations
- by design; see commented `backup` sidecar + prod notes at the top of
  `docker-compose.yml`).
- Tests (hermetic, no docker/network — in-process PGlite + `FakeRpcPort`):
- `bun test apps/api` (hash/pdf/unit + `src/test/*`: auth matrix, deposit
  idempotency,
- error shape, migrate idempotency). Prod: bake image once, pin by digest,
  inject secrets
- via env/vault (`api/.env.example` matrix), serve `api` replicas behind TLS,
  keep daily
- `pg_dump` + tested restores.
- Quick links: API 5-min guide `apps/api/README.md` · auth `api/src/auth/` ·
  worker `api/src/worker/`.
