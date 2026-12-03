# @adenda/api

Hono REST API (Postgres source of truth for off-chain metadata + CAP-84 Bell
deposits) and the `bell-relayer` worker. Full backend reference:
[`../HANDOFF.md`](../HANDOFF.md) §3.

## 5-minute quickstart

```bash
# 0. One-time install (workspace root apps/)
pnpm install

# 1. Postgres + pgAdmin
docker compose -f docker-compose.yml up -d postgres pgadmin
# → postgres localhost:5439 (adenda/adenda), pgAdmin localhost:5050

# 2. Migrate (idempotent — safe to re-run)
DATABASE_URL=postgres://adenda:adenda@localhost:5439/adenda bun src/entries/migrate.ts
# (from apps/api/)

# 3. Dev API (:3001)
pnpm --filter @adenda/api dev

# 4. Worker (separate shell; needs contract + token IDs, see .env.example; blank BELL_START_LEDGER starts at the latest Testnet ledger)
pnpm --filter @adenda/api worker

# 5. Tests (hermetic: in-process PGlite + FakeRpcPort — no docker, no network)
bun test
```

Env matrix: [`.env.example`](.env.example). Writes (`POST`/`PUT /api/*`) need
ed25519 wallet headers (`x-adenda-account`, `x-adenda-timestamp`,
`x-adenda-signature`); `GET` is public. Details in `../HANDOFF.md` §3.
