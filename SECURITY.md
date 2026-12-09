# Security Policy

## Reporting a vulnerability

**Do not open a public issue.** Report via [GitHub Private Vulnerability Reporting](../../security/advisories/new) (Security tab → Advisories → Report a vulnerability).

Include: affected component (`contracts/adenda`, `api`, `app`, infra), steps to reproduce or a failing test, and the impact you see (funds at risk, auth bypass, data leak). We aim to acknowledge within 72 hours and to fix critical fund-safety issues before any feature work.

## Scope

| Component | Path | Trust role |
|---|---|---|
| Adenda contract (Soroban) | `apps/contracts/adenda/` | Source of truth for money, states, signatures |
| API + `bell-relayer` worker | `apps/api/` | Verifies chain state via RPC; never moves funds itself |
| Web app | `apps/app/` | Builds transactions; signing happens in the user's wallet |
| Infra | `apps/docker-compose*.yml`, `apps/infra/` | Prod: Traefik TLS + API + Postgres. No secrets in images |

## Security model

### Who can do what (enforced with `require_auth` on-chain)

| Actor | Key holder | Powers |
|---|---|---|
| `platform_admin` | Operator wallet (single key on testnet, multisig planned) | `claim_*_deposit_receipt`, `refund_deposit_receipt`, `complete_project` |
| `admin` (PM / business) | Business operator | `create_project`, `add_node` (genesis only), `create_amendment`, `cancel_project` (jointly) |
| `funder` (client) | Client | Signs amendments, funds, `dispute_node`, `cancel_project` (jointly) |
| `payee` (providers) | Each provider | Signs amendments touching their node or its descendants, `submit_delivery` |
| `arbiter` (optional, neutral) | Independent third party | `approve_node`, `resolve_dispute`, `cancel_project` alone. Cannot be `admin` or `funder` |

- Cancels need the **arbiter alone** or **2-of-2 (admin + funder)** — and 2-of-2 is blocked while any delivery is in review or dispute is open (`ActiveDeliveryOrDispute`).
- `release_batch` is permissionless **by design**: it can only pay nodes that are `Approved`, fully funded, with approved dependencies. Anyone may trigger it; nobody can redirect it.
- Deploy-time config (`platform_admin`, token, `treasury`, `fee_bps` ≤ 500) is **immutable**: set once in `__constructor`, no update path. The fee cannot be raised later.

### Key custody

- Users hold their own keys. Wallets link per project via **SEP-53** short-lived, one-use signed challenges; the API stores **public keys + verification time only, never secrets**.
- Email OTP (Better Auth) identifies the human; it can never sign chain transactions — every Stellar action requires the linked wallet's signature.
- Non-GET API routes additionally require an `Origin` allowlist check and (for chain-writing seeds) ed25519 wallet headers.

### If a key is compromised

| Compromised | Blast radius | Why it's contained / what to do |
|---|---|---|
| `platform_admin` (operator) | Could claim/refund deposits and complete projects | Cannot credit nonexistent money (vault invariant below); cannot forge user signatures or move allocated funds to arbitrary addresses. Testnet: rotate by redeploying. Mainnet gate: multisig operator + spending limits (roadmap) |
| Project `admin` | Could propose structure/amendments | Cannot move funds alone: execution needs funder + affected signatures and real deposits; payouts need approvals |
| `funder` / `payee` | Their own funds / deliveries | Standard wallet compromise; out of scope for the contract, same as any Stellar account |
| API server / Postgres | Private metadata (names, evidence, invitation emails) | **No funds at risk**: the chain re-validates everything; forged off-chain rows can't create on-chain credit. Room screens gate actions on `inSync` RPC snapshots |
| Spoofed RPC / lying indexer | Fake "deposit detected" UI | Claims re-check `token.balance(contract)` on-chain; a claim for money that isn't there reverts (`VaultUnderfunded`) |

### Invariants (tested, not just documented)

1. `Σ allocated ≤ token.balance(contract)` — checked on every claim.
2. Per-project allocation accounting — one project can never spend another's deposits (`ProjectUnderfunded`).
3. `checked_add` everywhere; overfunding reverts (`Overfunding`), never silently accepted.
4. `Released`/`Cancelled` nodes are immutable and pay out exactly once, state-change + transfer in the same call.
5. One pending amendment per project; genesis scope locks after the first amendment (`GenesisLocked`) — every later change needs consensus.
6. `Approved ⇒ Funded`: only fully funded nodes with approved dependencies can be approved, released, or paid.
7. `payee` immutable after creation; deadlines must be future; no cycles in dependencies.
8. No tax, regulatory, or pricing logic lives in the contract — amounts are exact integers, never estimates.

Coverage: 49 Soroban unit tests (`test_security`, `test_audit`, `test_funding`, `test_disputes`, …), hermetic API tests (PGlite + fake RPC), Playwright room flow, CI on every PR.

## Audit status

**Not yet audited.** The vault is first-party code (narrow surface: `vault_adapter` + `settlement`), reviewed internally and invariant-tested, but no external firm has reviewed it.

Mainnet gates (all required, none started): external audit (SCF Audit Bank path) → multisig operator key + limits → USDC + funded accounts → production custody runbook. Until then: **testnet only, valueless tokens.**

## Operational security (production)

- Secrets (`BETTER_AUTH_SECRET` 32+, `POSTGRES_PASSWORD`, SMTP relay) come from `.env.prod` only — never committed (gitignored), every `CHANGE-ME` must be filled. See `apps/DEPLOY.md`.
- Prod compose runs no Mailpit/pgAdmin; TLS terminates at Traefik with Let's Encrypt.
- DB volume and certs persist across deploys; roll back with `git checkout <prev-sha>` + redeploy.
- Chain seed scripts (`apps/scripts/chain/`) write to **live testnet**: never in CI/schedule, never against mainnet config; each prints tx hashes + explorer links for review.
