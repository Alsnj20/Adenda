# Slice A — wallet auth + Bell relayer worker (mount notes for Slice B)

Slice A delivers mount-ready code. Slice B wires it in `http/routes.ts`,
`compose`, and `package.json`. Do NOT edit those files from this slice.

Decision: `POST /api/projects/:pid/deposits` requires the wallet signature too.
The relayer writes via direct repo import (`upsertBellDeposit`), never over
HTTP, so no service secret is needed. There is no unauthenticated HTTP write
path left.

## 1. `http/routes.ts` — where `requireWallet()` goes

`apps/api/src/auth/middleware.ts` exports two integration points:

- Hono app: `app.use("/api/*", requireWallet())` + `app.onError` returning
  `c.json({ error: err.message }, 401)`. The middleware passes GET/HEAD/OPTIONS
  through and guards every POST/PUT/PATCH/DELETE under `/api/*` (disputes POST,
  deposits POST, meta/nodes/amendments PUT, PDF POST).
- Current hand-rolled `createApp` router: it reads the body itself, so Hono
  middleware cannot wrap it. Call `verifyWalletRequest(req)` instead, at the top
  of each mutating branch:

```ts
import { verifyWalletRequest } from "./auth/middleware"

// inside createApp fetch(), before the dispute/deposits/meta PUT branches:
if (
	req.method === "POST" ||
	req.method === "PUT" ||
	req.method === "PATCH" ||
	req.method === "DELETE"
) {
	const auth = await verifyWalletRequest(req)
	if (!auth.ok) return jsonResponse(req, { error: auth.message }, auth.status)
	// actor = auth.actor (verified G… account); prefer it over body-supplied `actor`
}
```

Note: `verifyWalletRequest` clones the request before reading, so downstream
`readJsonBody(req)` still sees the full body.

Headers (client signs `canonicalJson({account, method, path, body, timestamp})`
with ed25519, base64 signature):

- `x-adenda-account` (G…), `x-adenda-timestamp` (unix secs, ±300s),
  `x-adenda-signature`

## 2. `compose` — worker service block

```yaml
bell-relayer:
	command: bun src/worker/index.ts
	env_file: .env
	environment:
		DATABASE_URL: postgres://adenda:adenda@postgres:5432/adenda
		USDC_SAC: ${USDC_SAC}
		BELL_CONTRACT_ID: ${BELL_CONTRACT_ID}
		SOROBAN_RPC_URL: ${SOROBAN_RPC_URL:-https://soroban-testnet.stellar.org}
		BELL_BATCH_LIMIT: ${BELL_BATCH_LIMIT:-100}
		BELL_POLL_INTERVAL_MS: ${BELL_POLL_INTERVAL_MS:-15000}
		BELL_PARTIES: ${BELL_PARTIES:-} # "pid:aid,pid:aid" for claimed reconciliation
	restart: unless-stopped
	depends_on:
		postgres:
			condition: service_healthy
```

Working directory must be `apps/api` (same as the `api` service).

## 3. `package.json` — script line to add

```json
"worker": "bun src/worker/index.ts"
```

(full `scripts`: `dev`, `start`, `seed`, `test`, `typecheck` unchanged +
`worker`).

## 4. Compliance notes

- `worker/poll.ts` imports the real `RpcPort`/`SacTransferEvent` types from
  `../ports/rpc` (Slice B) and narrows them to `BellRpcPort` (adds only the
  optional `getLatestLedger()` cursor bootstrap). `worker.test.ts` exercises
  both the local scripted fake and Slice B's `FakeRpcPort`.
- `worker/index.ts` constructs `new StellarRpcPort(rpcUrl)` directly.
- New files only: `auth/{wallet,middleware,index}.ts`, `db/repo-cursor.ts`,
  `worker/{poll,reconcile,rpc-events,index,worker.test}.ts` (+ this NOTE). No
  existing file touched.
