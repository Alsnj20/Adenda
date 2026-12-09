# Adenda

**Scope changes get lost in the chat. The money stays backed.**

Adenda is versioned, multiparty contract management for projects with subcontractors — built on Stellar. Every scope change links affected deliverables to their **costs, deadlines, and required signers**, and a Soroban contract activates it in **one atomic transaction** only when all signatures are in and the funds are locked.

No informal changes. No unbacked commitments. No working on empty promises.

[![Stellar Testnet](https://img.shields.io/badge/network-Stellar%20Testnet-7D00FF)](https://stellar.expert/explorer/testnet/contract/CA27ZF2HGA43YQ3DFD3TXWSEQ4ZYMQ6WZGMYHVNZQT3IGHSYJ3ZKJOYL)
[![Soroban SDK 30](https://img.shields.io/badge/Soroban-SDK%2030%20%C2%B7%20Protocol%2030-0AA9C2)](apps/contracts/adenda/)
[![CI](https://github.com/Alsnj20/Adenda/actions/workflows/build.yml/badge.svg)](https://github.com/Alsnj20/Adenda/actions/workflows/build.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-green)](apps/LICENSE)

👉 **New here?** [Watch the 30-second demo](#-demo) · **Evaluators:** [Testnet contract](#-live-on-stellar-testnet) · [Security model](SECURITY.md) · **Builders:** [Quickstart](#-quickstart) · [Docs](#-docs)

---

## The problem

1. **Changes are informal.** Client asks for extras over chat; nobody records who approved what, or what it costs.
2. **Commitments are unbacked.** Subcontractors start work on a promise; the money for the extra scope doesn't exist yet.
3. **Nobody sees their own risk.** A shared money pool hides which deliverable is actually funded.

## What Adenda does

- **Project rooms** for business, client, providers, and an optional neutral arbiter. Sign in with email; connect a wallet only when it's time to approve or sign.
- **Scope → approve → activate.** The business proposes scope and deliverables, the client approves, the room activates on-chain.
- **Bell deposits (CAP-84).** The client funds each project through multiplexed `W…` addresses; every deposit is reconciled on-chain, per deliverable.
- **A funded/unfunded board.** Each provider sees in seconds whether their work is backed (green) or still waiting on money (yellow/red).
- **Atomic amendments.** Scope or budget changes summon only the funder plus affected providers. All sign + full funding, or the graph doesn't move — a single transaction takes v1 → v2.
- **Delivery → review → pay.** Providers submit deliveries with evidence; a 7-day review window follows (approve, auto-finalize, or dispute to the arbiter); approved deliverables are paid in one batch.
- **Auditable closeout.** Cancel anytime (arbiter, or 2-of-2 admin + funder) with automatic refunds, plus a PDF report verified against Soroban RPC.

## 🔴 Live on Stellar Testnet

| | |
|---|---|
| **Adenda contract** | [`CA27ZF2H…JOYL`](https://stellar.expert/explorer/testnet/contract/CA27ZF2HGA43YQ3DFD3TXWSEQ4ZYMQ6WZGMYHVNZQT3IGHSYJ3ZKJOYL) (Soroban SDK 30) |
| **Payment token** | [`CCVLCJ5E…SPQ`](https://stellar.expert/explorer/testnet/contract/CCVLCJ5EGACGETHTLR6QXXGQMJIRYDWHDYIY6WOHOBQE23EBR2KWHSPQ) — XLM via SAC on testnet; USDC is the mainnet target |
| **RPC** | `https://soroban-testnet.stellar.org` |

## How it works

```mermaid
flowchart LR
    B[Business proposes scope] --> C[Client approves scope]
    C --> A[Activate on Stellar]
    A --> D[Client funds via W… address]
    D --> P[Providers deliver + evidence]
    P --> R{Review 7 days}
    R -->|approve / auto| PAY[Batch payout]
    R -->|dispute| ARB[Arbiter resolves]
    ARB --> PAY
```

Amendments follow the same rule at every step: **unanimity of the affected + full funding, or nothing moves.**

## Architecture

On-chain is the source of truth for money, states, and signatures. Off-chain is private collaboration data and a verified cache — never the ledger.

```mermaid
flowchart TB
    UI[React app · Vite + Stellar Wallets Kit] -->|invoke + SEP-53| SORO[Adenda contract · Soroban]
    UI -->|SAC transfer to W…| SAC[XLM SAC · testnet]
    SAC -->|balance| SORO
    SORO -->|transfer| SAC
    API[Hono API · Bun] -->|RPC getEvents + snapshots| SORO
    API --> PG[(PostgreSQL · metadata, Bell receipts, audit log)]
    UI -->|REST| API
```

| Component | Role |
|---|---|
| **Adenda contract (Soroban)** | Versioned DAG, signatures, atomic amendments, Bell vault accounting, delivery/dispute machine, batch settlement. 16 write endpoints, 9 read views, 15 typed events |
| **Bell / CAP-84** | Multiplexed `W…` deposit addresses per project/amendment; push + operator claim with a balance invariant |
| **API + `bell-relayer`** | Indexes SAC transfers into exact, event-keyed receipts; verifies every chain action before Postgres records it |
| **PostgreSQL** | Private data: invitations, memberships, scope drafts, evidence, dispute logs — anchored to on-chain hashes (`meta_hash` / `evidence_hash`) |
| **Wallets (SEP-53)** | Linked per project via short-lived signed challenges; the API stores public keys only, never secrets |

Full reference: [`apps/HANDOFF.md`](apps/HANDOFF.md) (contract ABI, REST API, indexer) · [ADR 0001](apps/docs/decisions/0001-room-workflow.md) (why off-chain rooms + on-chain verification).

### Contract API (summary)

Writes: `create_project` · `add_node` · `claim_node_deposit_receipt` · `claim_amendment_deposit_receipt` · `refund_deposit_receipt` · `complete_project` · `approve_node` · `submit_delivery` · `finalize_delivery` · `dispute_node` · `resolve_dispute` · `create_amendment` · `sign_amendment` · `cancel_amendment` · `release_batch` · `cancel_project`

Views: `preview_impact` · `get_dashboard` · `get_project` · `get_node` · `get_version` · `get_amendment` · `get_project_allocated` · `get_config` · `get_project_count`

Roles: `platform_admin` (operator claims/refunds) · `admin` (PM: structure, amendments) · `funder` (client: signs, funds, disputes) · `payee` (providers: sign affected nodes, deliver, get paid) · `arbiter` (optional neutral: resolves disputes, can cancel alone). Payout modes: `ByDeliverable` or `AllOrNothing`. Protocol fee: configurable `fee_bps`, capped at 500 (5%), immutable after deploy.

## 🔒 Security

Threat model, key custody, compromise scenarios, invariants, and audit status live in [**SECURITY.md**](SECURITY.md). The short version:

- Every state-changing endpoint enforces `require_auth` for its role; cancels need the arbiter or 2-of-2 (admin + funder).
- The vault invariant `Σ allocated ≤ token.balance(contract)` is checked on every claim — nonexistent money can never be credited.
- Testnet-only, **not yet audited**; mainnet requires an audit plus a multisig operator key. See the roadmap in SECURITY.md.

## 🚀 Quickstart

```bash
cd apps
docker compose up -d --build   # postgres -> migrate -> api :3001 + bell-relayer + app :5173
```

- App: <http://localhost:5173> · Mailpit (login codes): <http://localhost:8025> · API: <http://localhost:3001/api/health>
- Step-by-step demo script (Spanish): [GUIA-USO.md](GUIA-USO.md)
- Production deploy (single VPS, Traefik TLS): [apps/DEPLOY.md](apps/DEPLOY.md)

Checks: `pnpm --filter @adenda/api test` · `pnpm --filter @stellar-scaffold/ui-react test` · `cargo test --manifest-path contracts/adenda/Cargo.toml` (49 contract tests) · `pnpm --filter ./e2e test`

## 🗺️ Roadmap

- [x] Soroban core: DAG, atomic amendments, Bell vault, delivery/dispute machine, batch settlement
- [x] Rooms: email OTP + SEP-53 wallets, role-gated UI, PDF audit report
- [x] Testnet deployment + reproducible chain seeds
- [ ] Operator multisig + spending limits (testnet)
- [ ] External audit (SCF Audit Bank path)
- [ ] Mainnet: USDC, funded operator, production custody
- [ ] Fiat off-ramp decision (SEP-24 anchor vs. manual settlement) — see [ENDPOINTS_PENDIENTES.md](apps/ENDPOINTS_PENDIENTES.md)

## 📚 Docs

| Doc | What |
|---|---|
| [GUIA-USO.md](GUIA-USO.md) | Demo walkthrough (Spanish) |
| [apps/HANDOFF.md](apps/HANDOFF.md) | Contract ABI + REST API + indexer reference |
| [apps/RESUMEN.md](apps/RESUMEN.md) | Architecture & progress summary (Spanish) |
| [apps/DEPLOY.md](apps/DEPLOY.md) | Production deploy runbook |
| [apps/docs/decisions/](apps/docs/decisions/) | ADRs |
| [apps/scripts/chain/README.md](apps/scripts/chain/README.md) | Testnet seed scripts |
| [docs/specs/_archive/](docs/specs/_archive/) | Original specs (stale pre-refactor reference) |

## 🎬 Demo

30 seconds: room, Bell funding, board, and batch payout on Testnet.

![Adenda demo — room, Bell funding, board, batch payout on Testnet](docs/demo/adenda-demo.mp4)

> h264, 1080×1920, 30s, 14 MB · file at [`docs/demo/adenda-demo.mp4`](docs/demo/adenda-demo.mp4). If the player doesn't render in your client, open the file link directly.

---

Built on Stellar · Adenda contract on Testnet · Apache-2.0 ([apps/LICENSE](apps/LICENSE))
