import { expect, test } from "bun:test"
import { Address, Contract, Keypair, Networks, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk"
import { bellReceiptId, decodeDeposit, indexBellOnce } from "./bell-indexer"
import { createPgPool, runMigrations } from "./db/index"

const contractId = StrKey.encodeContract(Buffer.alloc(32, 77))
const tokenId = StrKey.encodeContract(Buffer.alloc(32, 78))
const sender = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 79)).publicKey()
const txHash = "ab".repeat(32)
const ledger = 1000
const config = { contractId, tokenId, startLedger: ledger, rpcUrl: "https://example.invalid" }
const mux = (7n << 32n) | 8n

function transfer(id: string, amount: bigint, target = contractId) {
	return {
		id, contractId: tokenId, type: "contract" as const, ledger, txHash,
		ledgerClosedAt: "2026-12-03T00:00:00Z", transactionIndex: 1, operationIndex: 0,
		inSuccessfulContractCall: true,
		topic: [xdr.ScVal.scvSymbol("transfer"), Address.fromString(sender).toScVal(), Address.fromString(target).toScVal()],
		value: xdr.ScVal.scvMap([
			new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("amount"), val: nativeToScVal(amount, { type: "i128" }) }),
			new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("to_muxed_id"), val: nativeToScVal(mux, { type: "u64" }) }),
		]),
	}
}

test("Bell receipts preserve exact amounts and distinguish transfers in the same transaction", () => {
	const issuer = new Contract(tokenId)
	const first = decodeDeposit({ ...transfer("first", 9_007_199_254_740_993n), contractId: issuer }, config)
	const second = decodeDeposit({ ...transfer("second", 1n), contractId: issuer }, config)
	const legacyRpc = transfer("legacy-rpc", 3n)
	delete (legacyRpc as { inSuccessfulContractCall?: boolean }).inSuccessfulContractCall
	const legacy = decodeDeposit({ ...legacyRpc, contractId: issuer }, config)
	expect(first?.amount).toBe("9007199254740993")
	expect(first?.projectId).toBe("7")
	expect(first?.amendmentId).toBe("8")
	expect(first?.receiptId).not.toBe(second?.receiptId)
	expect(legacy?.amount).toBe("3")
	expect(decodeDeposit({ ...transfer("first", 2n, tokenId), contractId: issuer }, config)).toBeNull()
	expect(decodeDeposit({ ...transfer("first", 2n), contractId: issuer, inSuccessfulContractCall: false }, config)).toBeNull()
})

const dbUrl = process.env.ADENDA_TEST_DATABASE_URL
test.skipIf(!dbUrl)("Bell indexing replays events idempotently and stops at a retention gap", async () => {
	const sql = createPgPool(dbUrl)
	let oldestLedger = ledger
	let latestLedger = ledger
	let scanned = 0
	const events = [transfer("first", 15n), transfer("second", 25n)].map((event) => ({
		...event, topic: event.topic.map((topic) => topic.toXDR("base64")), value: event.value.toXDR("base64"),
	}))
	const unrelated = transfer("unrelated", 5n, tokenId)
	const rawUnrelated = { ...unrelated, topic: unrelated.topic.map((topic) => topic.toXDR("base64")), value: unrelated.value.toXDR("base64") }
	const rpc = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(req) {
		const { method, id, params } = await req.json() as { method: string; id: number; params?: { pagination?: { cursor?: string } } }
		if (method === "getEvents") scanned++
		const firstPage = latestLedger === ledger && !params?.pagination?.cursor
		const page = latestLedger !== ledger ? events : firstPage
			? [...Array.from({ length: 199 }, () => rawUnrelated), events[0]] : [events[1]]
		const result = method === "getHealth" ? { status: "healthy", latestLedger, oldestLedger }
			: method === "getNetwork" ? { passphrase: Networks.TESTNET, protocolVersion: 30 }
			: { latestLedger, oldestLedger, events: page, cursor: firstPage ? "first-page" : "complete" }
		return Response.json({ jsonrpc: "2.0", id, result })
	} })
	const fixture = { ...config, rpcUrl: rpc.url.origin, allowHttp: true }
	const forgetCursor = () => sql`DELETE FROM relayer_cursors WHERE contract_id = ${contractId}`
	try {
		await runMigrations(sql)
		await indexBellOnce(sql, fixture)
		await forgetCursor()
		await indexBellOnce(sql, fixture)
		const deposits = await sql`SELECT receipt_id, tx_hash, amount_stroops::text AS amount, status
			FROM bell_deposits WHERE contract_id = ${contractId} ORDER BY event_id`
		expect(deposits.map((row) => ({ ...row }))).toEqual([
			{ receipt_id: bellReceiptId(contractId, "first"), tx_hash: txHash, amount: "15", status: "review" },
			{ receipt_id: bellReceiptId(contractId, "second"), tx_hash: txHash, amount: "25", status: "review" },
		])
		expect(scanned).toBe(4)
		const [indexed] = await sql`SELECT jsonb_typeof(payload) AS kind FROM chain_events WHERE contract_id = ${contractId} AND event_id = 'first'`
		expect(indexed.kind).toBe("object")
		latestLedger = ledger + 1
		const claimed = {
			...events[0], id: "receipt_claimed", contractId, ledger: latestLedger,
			topic: [
				xdr.ScVal.scvSymbol("deposit_claimed"),
				nativeToScVal(7n, { type: "u64" }),
				xdr.ScVal.scvBytes(Buffer.from(bellReceiptId(contractId, "first"), "hex")),
			].map((topic) => topic.toXDR("base64")),
			value: xdr.ScVal.scvMap([
				new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("amendment_id"), val: nativeToScVal(8n, { type: "u64" }) }),
				new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("amount"), val: nativeToScVal(15n, { type: "i128" }) }),
			]).toXDR("base64"),
		}
		events.push(claimed)
		await indexBellOnce(sql, fixture)
		const [updated] = await sql`SELECT status FROM bell_deposits WHERE contract_id = ${contractId} AND event_id = 'first'`
		expect(updated.status).toBe("claimed")
		oldestLedger = latestLedger = ledger + 3
		await expect(indexBellOnce(sql, fixture)).rejects.toThrow("history gap")
		const [cursor] = await sql`SELECT latest_ledger FROM relayer_cursors WHERE contract_id = ${contractId}`
		expect(Number(cursor.latest_ledger)).toBe(ledger + 1)
	} finally {
		await forgetCursor()
		await sql`DELETE FROM bell_deposits WHERE contract_id = ${contractId}`
		await sql`DELETE FROM chain_events WHERE contract_id = ${contractId}`
		rpc.stop(true)
		await sql.close()
	}
})
