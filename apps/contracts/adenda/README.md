# adenda (Soroban contract)

Versioned multiparty amendments over a DAG of payment obligations, with a
Bell (CAP-84) vault for deposits and batch settlement.

Stack: **Soroban SDK 30 / Protocol 30**, `#![no_std]`, target `wasm32v1-none`.
Live on testnet: `CA27ZF2HGA43YQ3DFD3TXWSEQ4ZYMQ6WZGMYHVNZQT3IGHSYJ3ZKJOYL`
([explorer](https://stellar.expert/explorer/testnet/contract/CA27ZF2HGA43YQ3DFD3TXWSEQ4ZYMQ6WZGMYHVNZQT3IGHSYJ3ZKJOYL)).

## Why it is excluded from the workspace

The scaffold plugin embeds stellar toolchain 28.1.0 and compiles **every**
Cargo workspace member; the SDK 30 build-script rejects toolchains < 30
(`requires stellar-cli v30.0.0+`). So `adenda` lives in `contracts/` but is
**excluded** from the workspace (`exclude = ["contracts/adenda"]`, own
lockfile and `target/`) and is built/deployed with the v30 CLI directly, not
via `stellar scaffold build`.

## Implemented scope

- ✅ DAG + acyclic validation, N-node mutation per amendment
- ✅ Signatures from funder + affected payees (downstream cascade), atomic execution
- ✅ Bell vault: push deposits to muxed `W…` + operator `claim_*_receipt` /
  `refund_deposit_receipt`, per-project allocation accounting, real SAC transfers
- ✅ Delivery machine: `submit_delivery` → 7-day review → `finalize_delivery`
  (permissionless) or `dispute_node` → `resolve_dispute` (arbiter)
- ✅ Settlement with real transfers: `release_batch`, `cancel_project`,
  `complete_project`, configurable fee (`fee_bps` ≤ 500, immutable after deploy)
- ✅ Payout modes `ByDeliverable` / `AllOrNothing`; `preview_impact` + `get_dashboard`
- ✅ 49 unit tests (`src/tests/`), incl. `test_security` and `test_audit`
- ❌ Not audited — testnet only (see root `SECURITY.md`)

## Layout

```
src/
├── lib.rs            # #![no_std] + module tree
├── contract.rs       # #[contractimpl] facade (delegates only)
├── error.rs          # AdendaError (1xx/2xx/3xx/4xx)
├── core/             # pure math: no storage, auth, or events
│   ├── types.rs      # Project, Node, Amendment, PayoutMode, ...
│   ├── dag.rs        # has_path + assert_valid_dependencies
│   ├── propagation.rs # affected downstream + required signers
│   ├── impact.rs     # simulate: budget/deadline/funding
│   └── views.rs      # AmendmentImpact, ProjectDashboard
├── storage/          # typed access (keys, config, project, node, amendment, vault)
├── modules/          # use cases: auth + core + storage + events
│   ├── project.rs    # init, create_project, add_node, approve_node
│   ├── amendment.rs + amendment_validate.rs + amendment_apply.rs
│   ├── delivery.rs   # submit/finalize/dispute/resolve
│   ├── settlement.rs # claim/refund/complete/release/cancel
│   ├── views.rs      # read-only projections
│   └── vault_adapter.rs  # ALL token movement + balance invariant
├── events/           # project, amendment, delivery, settlement
└── tests/            # setup + dag/amendment/settlement/propagation/funding/disputes/security/audit
```

## Endpoints

Authoritative ABI with params/auth: [`apps/HANDOFF.md`](../../HANDOFF.md) §2.

| Method | Auth | Effect |
|---|---|---|
| `create_project(admin, funder, arbiter?, payout_mode, meta_hash?)` | admin | project at v1 |
| `add_node(pid, payee, amount, deadline, deps, meta_hash?)` | admin | Draft node (genesis only) |
| `claim_node_deposit_receipt(pid, receipt, amount, allocations)` | platform_admin | credits a Bell push to genesis nodes |
| `claim_amendment_deposit_receipt(pid, aid, receipt, amount)` | platform_admin | credits a Bell push to a pending amendment; `true` if it executes |
| `refund_deposit_receipt(pid, receipt, sender, amount)` | platform_admin | returns an unclaimed push |
| `complete_project(pid)` | platform_admin | closes a fully released project |
| `approve_node(pid, nid, approver)` | funder or arbiter | funded node → Approved |
| `submit_delivery(pid, nid, evidence_hash?)` | payee | opens the 7-day review window |
| `finalize_delivery(pid, nid)` | permissionless (after window) | auto-approves an uncontested delivery |
| `dispute_node(pid, nid, evidence_hash?)` | funder (within window) | freezes the node for arbitration |
| `resolve_dispute(pid, nid, approve)` | arbiter | ends the dispute with a verdict |
| `create_amendment(pid, changes, meta_hash?)` | admin | computes signers + funding, emits event |
| `sign_amendment(pid, aid, signer)` | required signer | signs; `true` if it executes |
| `cancel_amendment(pid, aid, caller)` | admin / funder / arbiter | voids a pending amendment, refunds its deposits |
| `release_batch(pid, node_ids)` | permissionless | Approved + funded → Released, real transfers + fee |
| `cancel_project(pid, by_arbiter)` | arbiter alone, or admin + funder 2-of-2 | pays Approved, refunds the rest |
| `preview_impact` / `get_dashboard` / getters | — | pure views, no writes |

## Key invariants

- Atomicity: no full signatures + full funding ⇒ the graph doesn't move.
- Signers = funder + payees of mutated + downstream-cascade nodes (deduped).
- Touching an Approved node returns it to Funded/Draft (re-approval required).
- Released/Cancelled immutable; nodes never deleted; `payee` immutable.
- Vault: `Σ allocated ≤ token.balance(contract)` on every claim; per-project isolation.
- `Approved ⇒ Funded`; caps reject overfunding; future-only deadlines; no DAG cycles.
- Threat model + audit status: root `SECURITY.md`.

## How to run (from `apps/`)

```sh
# Unit tests
cargo +stable test --locked --manifest-path contracts/adenda/Cargo.toml

# Filter by module or test name
cargo +stable test --locked --manifest-path contracts/adenda/Cargo.toml test_security
cargo +stable test --locked --manifest-path contracts/adenda/Cargo.toml stays_on_v1_until_last_signature

# Build (requires stellar-cli >= 30)
stellar contract build --manifest-path contracts/adenda/Cargo.toml
# → contracts/adenda/target/wasm32v1-none/release/adenda.wasm

# Deploy to testnet (or pnpm build:adenda: build+deploy+bindings)
stellar contract deploy \
  --wasm contracts/adenda/target/wasm32v1-none/release/adenda.wasm \
  --source-account me --network testnet
```

The generated TS client is not hand-edited (regenerated). Since the scaffold
rewrites `app-lib/clients/index.ts` on each build without knowing adenda, the
frontend imports the client by path
(`@stellar-scaffold/app-lib/clients/adenda/dist/index.js`, see `exports` in
`app-lib/package.json`), not from the barrel.
