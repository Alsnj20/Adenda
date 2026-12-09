# Adenda — Frontend & Backend Handoff Reference

## 1. Local Stack Quickstart

```bash
# 1. Start full backend + Mailpit + frontend (postgres -> migrate -> api :3001 + bell-relayer + frontend :5173)
docker compose -f apps/docker-compose.yml up -d --build

# Or run API / worker / frontend directly on the host after postgres + mailpit + migrate:
docker compose -f apps/docker-compose.yml up -d postgres mailpit
DATABASE_URL=postgres://adenda:adenda@localhost:5439/adenda bun apps/api/src/entries/migrate.ts
pnpm --dir apps --filter @adenda/api dev
pnpm --dir apps --filter @adenda/api worker
pnpm --dir apps --filter @stellar-scaffold/ui-react dev
```

- **PostgreSQL**: `postgres://adenda:adenda@localhost:5439/adenda`
- **Mailpit UI**: `http://127.0.0.1:8025` (SMTP exposed at `127.0.0.1:1025` for host dev and `mailpit:1025` inside Compose)
- **Local platform admin**: `admin@adenda.test` is preconfigured in `PLATFORM_ADMIN_EMAILS` so teammates can sign in via Mailpit OTP and approve business accounts from the UI (override in `apps/.env`; see `apps/.env.example`)
- **pgAdmin** (optional): `docker compose -f apps/docker-compose.yml --profile tools up -d pgadmin` → `http://localhost:5050` (`admin@example.com` / `adenda`)
- **API Base URL**: `http://localhost:3001` (frontend proxies `/api` automatically; both `http://localhost:5173` and `http://127.0.0.1:5173` are trusted in dev, plus extra origins in `CORS_ORIGIN`)
- **Frontend**: `http://localhost:5173`
- **Bell Indexer**: Configure the Bell contract, token, and Testnet RPC. If `BELL_START_LEDGER` is blank, the worker starts at the current Testnet ledger and indexes new demo activity; set it only when replaying recent history.
- **Local fixtures / demo scripts**: `apps/scripts/chain/seed-production-demo.ts` and `apps/scripts/new-flow.ts` are local Testnet fixture scripts; room-scoped API writes require an authenticated Better Auth session, active room membership/role, and a SEP-53 linked wallet.

---

## 2. Soroban Contract ABI (Current)

Client wrapper: `apps/app/src/lib/adenda-client.ts`. Contract source: `apps/contracts/adenda/src/contract.rs`.

### Write Endpoints (16)

| # | Contract Function | Parameters | Returns | Auth |
|---|---|---|---|---|
| 1 | `__constructor` | `platform_admin: Address, usdc: Address, treasury: Address, fee_bps: u32` | `()` | Deploy-time (`fee_bps <= 500`) |
| 2 | `create_project` | `admin: Address, funder: Address, arbiter: Option<Address>, payout_mode: PayoutMode, meta_hash: Option<BytesN<32>>` | `u64` (`project_id`) | `admin` |
| 3 | `add_node` | `project_id: u64, payee: Address, amount: i128, deadline: u64, dependencies: Vec<u64>, meta_hash: Option<BytesN<32>>` | `u64` (`node_id`) | `project.admin` (genesis only) |
| 4 | `claim_node_deposit_receipt` | `project_id: u64, receipt: BytesN<32>, amount: i128, allocations: Vec<(u64, i128)>` | `()` | `platform_admin` |
| 5 | `claim_amendment_deposit_receipt` | `project_id: u64, amendment_id: u64, receipt: BytesN<32>, amount: i128` | `bool` (`executed`) | `platform_admin` |
| 6 | `refund_deposit_receipt` | `project_id: u64, receipt: BytesN<32>, sender: Address, amount: i128` | `()` | `platform_admin` |
| 7 | `complete_project` | `project_id: u64` | `()` | `platform_admin` |
| 8 | `approve_node` | `project_id: u64, node_id: u64, approver: Address` | `()` | `approver` (`funder` or `arbiter`) |
| 9 | `submit_delivery` | `project_id: u64, node_id: u64, evidence_hash: Option<BytesN<32>>` | `u64` (`review_deadline`) | `node.payee` |
| 10 | `finalize_delivery` | `project_id: u64, node_id: u64` | `()` | Permissionless (after 7d window) |
| 11 | `dispute_node` | `project_id: u64, node_id: u64, evidence_hash: Option<BytesN<32>>` | `()` | `project.funder` (within 7d window) |
| 12 | `resolve_dispute` | `project_id: u64, node_id: u64, approve: bool` | `NodeStatus` | `project.arbiter` |
| 13 | `create_amendment` | `project_id: u64, changes: Vec<NodeChange>, meta_hash: Option<BytesN<32>>` | `u64` (`amendment_id`) | `project.admin` |
| 14 | `sign_amendment` | `project_id: u64, amendment_id: u64, signer: Address` | `bool` (`executed`) | `signer` (required signer) |
| 15 | `cancel_amendment` | `project_id: u64, amendment_id: u64, caller: Address` | `i128` (`refunded`) | `caller` (`admin`, `funder`, or `arbiter`) |
| 16 | `release_batch` / `cancel_project` | `(project_id, node_ids)` / `(project_id, by_arbiter)` | `()` / `i128` | Permissionless / `arbiter` or 2-of-2 |

### Read-Only Views (9)

`preview_impact`, `get_dashboard`, `get_project`, `get_node`, `get_version`, `get_amendment`, `get_project_allocated`, `get_config`, `get_project_count`.

### `PayoutMode` & `NodeChange`

- **`PayoutMode`**: `ByDeliverable` | `AllOrNothing`
- **`NodeChange` (alphabetical ScVal map keys)**: `amount`, `deadline`, `dependencies`, `meta_hash`, `payee`, `target`

---

## 3. PostgreSQL & Hono REST API (`http://localhost:3001/api`)

### Authentication & Authorization Model

- **Sessions**: Better Auth (`/api/auth/*`) with verified email (`emailVerified = true`). Unauthenticated requests to protected routes return `401`.
- **Origin guard**: Non-GET requests from untrusted `Origin` headers are rejected with `403`.
- **Wallets (SEP-53)**: Users link Stellar public keys via `/api/wallets/challenge` + `/api/wallets/verify` (SEP-53 signed challenge bound to the active session).
- **Room membership & roles**: Access to `/api/rooms/:id/*` and `/api/projects/:pid/*` requires active `project_memberships` (`business`, `client`, `provider`, `arbiter`) or verified `platform_admin` operator wallet for Bell endpoints.
  - `business` + `client`: full room bundle, deposits list, PDF report.
  - `provider`: scoped view restricted to assigned deliverables.
  - `disputes`: requires role match (`deliver`: `provider`/`business`, `dispute`: `client`, `resolve`: `arbiter`), linked Stellar wallet matching on-chain actor, and confirmed on-chain transaction event matching `evidence_hash`.
  - `meta`/`nodes`/`amendments` writes: `business` role + active room + linked on-chain `project.admin`.

### Key Routes

| Method & Path | Access | Purpose |
|---|---|---|
| `GET /api/health` | Public | DB healthcheck (`{ ok: true, db: "postgres" }`) |
| `/api/auth/*` | Public | Better Auth sign-up, verification, sign-in, session |
| `GET /api/invitations/preview?token=` | Public | Preview valid invitation email |
| `POST /api/wallets/challenge`, `POST /api/wallets/verify`, `GET /api/wallets` | Verified session | SEP-53 wallet linking |
| `POST /api/business-applications` | Verified session | Apply for business account |
| `GET / PATCH /api/admin/business-accounts/:id` | `PLATFORM_ADMIN_EMAILS` | Approve/reject business accounts |
| `GET /api/projects` | Verified session | List active rooms for current user |
| `POST /api/rooms` | Approved business | Create draft project room |
| `POST /api/invitations/accept` | Verified session | Accept room invitation |
| `GET / POST / PUT /api/rooms/:id/*` | Room members (role-gated) | Room detail, invitations, scope, deliverables, activate, bundle, meta, disputes, PDF |
| `GET /api/rooms/:id/bell`, `POST /api/rooms/:id/bell/{claim,refund,complete}` | `business`/`client` (read), `platform_admin` (actions) | Bell deposit status & exact receipt actions |
| `GET /api/admin/bell/rooms` | `platform_admin` wallet | List active rooms on configured Bell contract |

### Room pid mapping (`chain_project_id` ↔ `metadata_pid`)

- Each room carries two ids: `chain_project_id` (on-chain Bell project id) and `metadata_pid` (negative off-chain metadata namespace). Wiring: `rooms-actions.ts` (`numericPid = Number(room.chain_project_id)`).
- Off-chain metadata tables (`projects_meta`, `nodes_meta`, `amendments_meta`, `dispute_logs`) are keyed by `metadata_pid`; chain-facing reads (`bell_deposits`, on-chain snapshots) use `chain_project_id`. API responses always expose the chain pid.

| Endpoint | Reads by | Repo call |
|---|---|---|
| `GET .../bundle` | `metadata_pid`, relabeled to chain pid | `getBundle(sql, metadata_pid, numericPid)` (`repo-projects.ts`) |
| `GET .../deposits` | chain pid | `listBellDeposits(sql, numericPid, contract)` (`repo-disputes.ts`) |
| `GET/POST .../report.pdf` | both | `handleReportPdf(sql, c, numericPid, contract, metadataPid)` |
| `POST .../nodes/:nid/disputes`, `PUT .../meta`, `PUT .../nodes/:nid`, `PUT .../amendments/:aid` | `metadata_pid` write, chain pid in response | `insertDispute` / `upsertProject` / `upsertNode` / `upsertAmendment` with `pid: metadataPid` |
| `GET/POST .../bell*` | chain pid | `bell_deposits WHERE pid = chain_project_id` + `bellRead(config, …)` (`routes/bell.ts`) |

### Migrations (`apps/api/migrations/001–005`)

Run once via `migrate` service (`bun src/entries/migrate.ts`). Uses `pg_advisory_xact_lock` and `schema_migrations` to apply `001_init.sql` through `005_room_metadata_namespace.sql` idempotently on fresh or existing databases.

---

## 4. Bell Indexer Worker (`apps/api/src/worker/index.ts`, service `bell-relayer`)

- **Single worker process**: Only `bell-relayer` runs the polling loop (`indexBellOnce` in `apps/api/src/bell-indexer.ts`).
- **Event-keyed exact receipts**: Indexes SAC `transfer` events into `bell_deposits` keyed by `(network, contract_id, event_id)` with deterministic `receipt_id = sha256(network:contractId:eventId)` — multiple transfers in the same transaction are preserved distinctly.
- **Deposit states**: `detected` (funder matches active room), `review` (unknown project/inactive room/unexpected sender), `claimed` (`deposit_claimed` event), `refunded` (`deposit_refunded` event), `failed`.
- **Cursor safety**: Event writes and `relayer_cursors.latest_ledger` updates execute inside a single PostgreSQL transaction; any failure rolls back without advancing the cursor. Retention gaps (`start < health.oldestLedger`) abort explicitly.

### Manual Bell-claim flow (platform admin)

- **Read**: `GET /api/rooms/:id/bell` returns `{ deposits, canClose, canOperate, inSync }` (`business`/`client` or operator wallet). Actions require `inSync` plus the linked operator wallet matching on-chain `platform_admin` (`routes/bell.ts`).
- **Claim**: `POST /api/rooms/:id/bell/claim` with `{ eventId, allocations }` returns the exact contract call to submit from the admin wallet — `{ method: "claim_node_deposit_receipt", projectId, receiptId, amountStroops, allocations }` for funding deposits, or `{ method: "claim_amendment_deposit_receipt", …, amendmentId }` when the deposit's `aid != 0` (must match `pending_amendment_id` and fit the outstanding balance). Node allocations (1–20) must sum to the deposit and fit each `Draft` node's unfunded balance.
- **Refund / complete**: `POST .../bell/refund` returns `{ method: "refund_deposit_receipt", projectId, receiptId, sender, amountStroops }` for `detected`/`review` deposits; `POST .../bell/complete` returns `{ method: "complete_project", projectId }` once every node is `Released`, nothing remains allocated, and all deposits are `claimed`/`refunded`. The indexer flips deposit state on the matching chain event.

---

## 5. Verification Commands

```bash
# Install workspace dependencies
pnpm --dir apps install --frozen-lockfile

# API typecheck & tests (hermetic PGlite + Bell indexer)
pnpm --dir apps --filter @adenda/api typecheck
pnpm --dir apps --filter @adenda/api test

# Frontend typecheck & Vitest
pnpm --dir apps --filter @stellar-scaffold/ui-react typecheck
pnpm --dir apps --filter @stellar-scaffold/ui-react test

# Soroban contract tests
cargo test --manifest-path apps/Cargo.toml

# Docker Compose validation
docker compose -f apps/docker-compose.yml config
```
