# Chain seeds (Stellar Testnet) — NOT the database seed

These scripts write to the **live Stellar Testnet chain** via the `stellar`
CLI (deploy calls, Bell `W…` push/claim, muxed-contract funding). Every run
spends testnet resources and mutates shared on-chain state.

## DO NOT RUN blindly

- Never run these in CI, on a schedule, or against mainnet config.
- Each script prints every transaction hash + a Stellar Expert link; review
  the plan it prints before confirming.
- `seed-production-demo.ts` optionally syncs rows to the local API
  (`PUBLIC_API_URL`, signed with `SEED_SECRET_KEY`); without the key it only
  touches the chain.

## Required env

Resolved as `process.env` → `apps/app/.env` → `target/adenda.contract.json` →
live-default fallback:

| Var | Meaning |
|---|---|
| `PUBLIC_ADENDA_CONTRACT_ID` | Adenda contract (default: testnet `CA27ZF…JOYL`) |
| `PUBLIC_USDC_CONTRACT_ID` | USDC issuer contract (default: testnet `CCVLC…SPQ`) |
| `PUBLIC_STELLAR_NETWORK` | `testnet` (default) |
| `PUBLIC_DEMO_*` | Actor addresses (`seed-andes.ts` requires PM/CLIENTE/DATOS/DISENO/AUDITORIA/REDACCION) |
| `SEED_SECRET_KEY` | Stellar secret seed for API sync (demo only, never commit) |

`lib/seed-auth.ts` signs local API writes with the same ed25519 scheme the
API verifies (`apps/api/src/auth/wallet.ts`); it is only imported by
`seed-production-demo.ts`.

## How this differs from `apps/api/src/db/seed.ts`

| | `scripts/chain/*` | `api/src/db/seed.ts` (`bun run seed` in `apps/api`) |
|---|---|---|
| Target | Stellar Testnet ledger | Local Postgres (`DATABASE_URL`) |
| Effect | On-chain projects/deposits (public, irreversible) | Off-chain rows: projects, rooms, demo users (idempotent, re-runnable) |
| Safe to re-run | **No** — creates new chain state | Yes — `ON CONFLICT DO NOTHING`/upserts, reports created/skipped |

Local demo login (`negocio@adenda.local` etc.) needs only the DB seed. Run a
chain seed only when the demo needs fresh on-chain fixtures.

Related but out of scope: `../new-flow.ts` is an interactive chain-writing
flow CLI that stays at `scripts/` (it takes its contract IDs from the same
env vars).
