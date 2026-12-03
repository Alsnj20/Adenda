import { describe, expect, test } from "bun:test"
import { Keypair } from "@stellar/stellar-sdk"
import { Hono } from "hono"
import { encodeMuxId } from "@adenda/contracts"
import { requireWallet, type WalletActorVariables } from "../auth/middleware"
import { WALLET_HEADER_ACCOUNT, WALLET_HEADER_SIGNATURE, WALLET_HEADER_TIMESTAMP, buildSignPayload } from "../auth/wallet"
import { FakeRpcPort } from "../ports/rpc"
import { BELL_CURSOR_KEY, pollOnce, type BellRpcPort, type PollStore, type SacTransferEvent } from "./poll"
import { matchClaims, reconcileOnce, type DetectedDeposit, type ReconcileStore } from "./reconcile"
import type { FundsLockedTotal } from "./rpc-events"
function mux(pid: number, aid: number): bigint {
	return encodeMuxId(BigInt(pid), BigInt(aid))
}

function transfer(overrides: Partial<SacTransferEvent> & { txHash: string }): SacTransferEvent {
	return {
		amount: 1_000_000n,
		from: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
		ledger: 100,
		to: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
		toMuxedId: mux(1, 2),
		...overrides,
	}
}

function scriptedRpc(pages: SacTransferEvent[][], latestLedger = 10_000): BellRpcPort & { calls: number } {
	const rpc = {
		calls: 0,
		async getLatestLedger() {
			return latestLedger
		},
		async getSacTransferEvents() {
			const page = pages[rpc.calls] ?? []
			rpc.calls += 1
			return page
		},
	} as BellRpcPort & { calls: number }
	return rpc
}

interface MemoryRow {
	txHash: string
	ledger: number
	pid: number
	aid: number
	amountStroops: string
	status: string
}

function memoryStore(): PollStore & ReconcileStore & {
	deposits: Map<string, MemoryRow>
	cursors: Map<string, number>
	upserts: number
	claimed: string[]
} {
	const deposits = new Map<string, MemoryRow>()
	const cursors = new Map<string, number>()
	const store = {
		claimed: [] as string[],
		cursors,
		deposits,
		upserts: 0,
		async getCursor(key: string) {
			return cursors.get(key) ?? null
		},
		async listDetectedByParty(pid: number, aid: number): Promise<DetectedDeposit[]> {
			return [...deposits.values()]
				.filter((row) => row.pid === pid && row.aid === aid && row.status === "detected")
				.map((row) => ({
					aid: row.aid,
					amountStroops: BigInt(row.amountStroops),
					ledger: row.ledger,
					pid: row.pid,
					txHash: row.txHash,
				}))
		},
		async markClaimed(txHash: string) {
			const row = deposits.get(txHash)
			if (row) row.status = "claimed"
			store.claimed.push(txHash)
		},
		async setCursor(key: string, ledger: number) {
			cursors.set(key, Math.max(cursors.get(key) ?? -1, ledger))
			return cursors.get(key) ?? ledger
		},
		async upsertDeposit(input: { txHash: string; ledger: number; pid: number; aid: number; muxId: string; sender: string; amountStroops: string }) {
			store.upserts += 1
			if (!deposits.has(input.txHash)) {
				deposits.set(input.txHash, { ...input, status: "detected" })
			}
			return deposits.get(input.txHash)
		},
	}
	return store
}

const POLL_OPTS = { batchLimit: 100, contractId: "CBELL", usdc: "CUSDC" }

describe("bell poll worker", () => {
	test("persists decoded deposits and advances the cursor", async () => {
		const rpc = scriptedRpc([[transfer({ txHash: "a", ledger: 901 }), transfer({ txHash: "b", ledger: 905 })]])
		const store = memoryStore()
		const result = await pollOnce(rpc, store, POLL_OPTS)
		expect(result.fromLedger).toBe(9900)
		expect(result.inserted).toBe(2)
		expect(result.skippedMalformed).toBe(0)
		expect(result.cursor).toBe(905)
		expect(store.deposits.size).toBe(2)
		expect(store.deposits.get("a")?.ledger).toBe(901)
		expect(store.deposits.get("a")?.pid).toBe(1)
		expect(store.deposits.get("a")?.aid).toBe(2)
	})

	test("idempotent double-poll: same tx twice keeps one row", async () => {
		const page = [transfer({ txHash: "dup", ledger: 950 })]
		const rpc = new FakeRpcPort([page, page])
		const store = memoryStore()
		await pollOnce(rpc, store, POLL_OPTS)
		const second = await pollOnce(rpc, store, POLL_OPTS)
		expect(store.deposits.size).toBe(1)
		expect(store.upserts).toBe(2)
		expect(second.fromLedger).toBe(951)
		expect(second.cursor).toBe(950)
		expect(rpc.calls[1]?.contractId).toBe("CBELL")
		expect(rpc.calls[1]?.fromLedger).toBe(951)
		expect(rpc.calls[1]?.usdc).toBe("CUSDC")
	})

	test("cursor advances only on success: failed write keeps the old cursor", async () => {
		const rpc = scriptedRpc([[transfer({ txHash: "x", ledger: 960 })]])
		const store = memoryStore()
		let calls = 0
		const failing: PollStore = {
			...store,
			async upsertDeposit() {
				calls += 1
				throw new Error("boom")
			},
		}
		await pollOnce(rpc, failing, POLL_OPTS).then(
			() => {
				throw new Error("expected pollOnce to reject")
			},
			(error: unknown) => {
				expect((error as Error).message).toBe("boom")
			},
		)
		expect(calls).toBe(1)
		expect(await store.getCursor(BELL_CURSOR_KEY)).toBeNull()
	})

	test("malformed mux (null id) is skipped without moving past valid rows", async () => {
		const rpc = scriptedRpc([[
			transfer({ txHash: "bad", ledger: 970, toMuxedId: null }),
			transfer({ txHash: "good", ledger: 971 }),
		]])
		const store = memoryStore()
		const result = await pollOnce(rpc, store, POLL_OPTS)
		expect(result.skippedMalformed).toBe(1)
		expect(result.inserted).toBe(1)
		expect(store.deposits.has("bad")).toBe(false)
		expect(store.deposits.has("good")).toBe(true)
		expect(result.cursor).toBe(971)
	})
})

describe("matchClaims (pure)", () => {
	const rows: DetectedDeposit[] = [
		{ aid: 2, amountStroops: 100n, ledger: 10, pid: 1, txHash: "first" },
		{ aid: 2, amountStroops: 200n, ledger: 11, pid: 1, txHash: "second" },
		{ aid: 2, amountStroops: 50n, ledger: 12, pid: 1, txHash: "third" },
	]
	const totals: FundsLockedTotal[] = [{ aid: 2, pid: 1, totalStroops: 300n }]

	test("claims oldest rows while the locked total covers them (strict FIFO)", () => {
		expect(matchClaims(rows, totals)).toEqual(["first", "second"])
	})

	test("full coverage claims everything; zero total claims nothing", () => {
		expect(matchClaims(rows, [{ aid: 2, pid: 1, totalStroops: 350n }])).toEqual(["first", "second", "third"])
		expect(matchClaims(rows, [{ aid: 2, pid: 9, totalStroops: 999n }])).toEqual([])
	})

	test("reconcileOnce marks covered rows claimed via the store", async () => {
		const store = memoryStore()
		for (const row of rows) {
			store.deposits.set(row.txHash, {
				aid: row.aid,
				amountStroops: row.amountStroops.toString(),
				ledger: row.ledger,
				pid: row.pid,
				status: "detected",
				txHash: row.txHash,
			})
		}
		const result = await reconcileOnce(store, [{ aid: 2, pid: 1 }], totals)
		expect(result.claimed).toEqual(["first", "second"])
		expect(store.claimed).toEqual(["first", "second"])
		expect(store.deposits.get("third")?.status).toBe("detected")
	})
})

describe("wallet auth middleware (Hono)", () => {
	const keypair = Keypair.random()
	const account = keypair.publicKey()

	function signedHeaders(method: string, path: string, body: string, timestamp: number, signer = keypair): Record<string, string> {
		// The claimed account stays fixed; `signer` produces the signature, so a
		// different keypair yields a genuinely invalid signature.
		const payload = buildSignPayload({ account, body, method, path, timestamp })
		const signature = Buffer.from(signer.sign(new TextEncoder().encode(payload))).toString("base64")
		return {
			[WALLET_HEADER_ACCOUNT]: account,
			[WALLET_HEADER_SIGNATURE]: signature,
			[WALLET_HEADER_TIMESTAMP]: String(timestamp),
		}
	}

	function authedApp(): Hono<{ Variables: WalletActorVariables }> {
		const app = new Hono<{ Variables: WalletActorVariables }>()
		app.use("/api/*", requireWallet())
		app.onError((error, c) => c.json({ error: error.message }, 401))
		app.post("/api/projects/:pid/deposits", (c) => c.json({ ok: true, actor: c.get("actor") }, 201))
		return app
	}

	test("200 + actor on a valid wallet signature", async () => {
		const app = authedApp()
		const now = Math.floor(Date.now() / 1000)
		const body = JSON.stringify({ txHash: "abc" })
		const response = await app.request("/api/projects/1/deposits", {
			body,
			headers: { "Content-Type": "application/json", ...signedHeaders("POST", "/api/projects/1/deposits", body, now) },
			method: "POST",
		})
		expect(response.status).toBe(201)
		const payload = (await response.json()) as { actor: string }
		expect(payload.actor).toBe(account)
	})

	test("401 on missing headers, stale timestamp, and bad signature", async () => {
		const app = authedApp()
		const now = Math.floor(Date.now() / 1000)
		const body = JSON.stringify({ txHash: "abc" })
		const missing = await app.request("/api/projects/1/deposits", { body, headers: { "Content-Type": "application/json" }, method: "POST" })
		expect(missing.status).toBe(401)
		const stale = await app.request("/api/projects/1/deposits", {
			body,
			headers: { "Content-Type": "application/json", ...signedHeaders("POST", "/api/projects/1/deposits", body, now - 301) },
			method: "POST",
		})
		expect(stale.status).toBe(401)
		const other = Keypair.random()
		const wrong = await app.request("/api/projects/1/deposits", {
			body,
			headers: { "Content-Type": "application/json", ...signedHeaders("POST", "/api/projects/1/deposits", body, now, other) },
			method: "POST",
		})
		expect(wrong.status).toBe(401)
	})
})
