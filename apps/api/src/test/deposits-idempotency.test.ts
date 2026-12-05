import { describe, expect, test } from "bun:test"
import {
	Address,
	Contract,
	Keypair,
	Networks,
	nativeToScVal,
	StrKey,
	xdr,
} from "@stellar/stellar-sdk"
import {
	type BellConfig,
	bellReceiptId,
	decodeDeposit,
	indexBellOnce,
} from "../bell-indexer"
import { withTestDb } from "./harness"

const contractId = StrKey.encodeContract(Buffer.alloc(32, 77))
const tokenId = StrKey.encodeContract(Buffer.alloc(32, 78))
const sender = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 79)).publicKey()
const txHash = "ab".repeat(32)
const startLedger = 1000
const mux = (7n << 32n) | 8n

function makeTransferEvent(
	id: string,
	amount: bigint,
	ledger = startLedger,
	target = contractId,
) {
	return {
		id,
		contractId: tokenId,
		type: "contract" as const,
		ledger,
		txHash,
		ledgerClosedAt: "2026-12-03T00:00:00Z",
		transactionIndex: 1,
		operationIndex: 0,
		inSuccessfulContractCall: true,
		topic: [
			xdr.ScVal.scvSymbol("transfer"),
			Address.fromString(sender).toScVal(),
			Address.fromString(target).toScVal(),
		],
		value: xdr.ScVal.scvMap([
			new xdr.ScMapEntry({
				key: xdr.ScVal.scvSymbol("amount"),
				val: nativeToScVal(amount, { type: "i128" }),
			}),
			new xdr.ScMapEntry({
				key: xdr.ScVal.scvSymbol("to_muxed_id"),
				val: nativeToScVal(mux, { type: "u64" }),
			}),
		]),
	}
}

function serializeEvent(event: ReturnType<typeof makeTransferEvent>) {
	return {
		...event,
		topic: event.topic.map((t) => t.toXDR("base64")),
		value: event.value.toXDR("base64"),
	}
}

function makeClaimedEvent(
	id: string,
	receiptId: string,
	amount: bigint,
	ledger: number,
) {
	return {
		id,
		contractId,
		type: "contract" as const,
		ledger,
		txHash: "cd".repeat(32),
		ledgerClosedAt: "2026-12-03T00:01:00Z",
		transactionIndex: 1,
		operationIndex: 0,
		inSuccessfulContractCall: true,
		topic: [
			xdr.ScVal.scvSymbol("deposit_claimed"),
			nativeToScVal(7n, { type: "u64" }),
			xdr.ScVal.scvBytes(Buffer.from(receiptId, "hex")),
		].map((t) => t.toXDR("base64")),
		value: xdr.ScVal.scvMap([
			new xdr.ScMapEntry({
				key: xdr.ScVal.scvSymbol("amendment_id"),
				val: nativeToScVal(8n, { type: "u64" }),
			}),
			new xdr.ScMapEntry({
				key: xdr.ScVal.scvSymbol("amount"),
				val: nativeToScVal(amount, { type: "i128" }),
			}),
		]).toXDR("base64"),
	}
}

function makeRefundedEvent(
	id: string,
	receiptId: string,
	amount: bigint,
	ledger: number,
) {
	return {
		id,
		contractId,
		type: "contract" as const,
		ledger,
		txHash: "ef".repeat(32),
		ledgerClosedAt: "2026-12-03T00:02:00Z",
		transactionIndex: 1,
		operationIndex: 0,
		inSuccessfulContractCall: true,
		topic: [
			xdr.ScVal.scvSymbol("deposit_refunded"),
			nativeToScVal(7n, { type: "u64" }),
			xdr.ScVal.scvBytes(Buffer.from(receiptId, "hex")),
		].map((t) => t.toXDR("base64")),
		value: xdr.ScVal.scvMap([
			new xdr.ScMapEntry({
				key: xdr.ScVal.scvSymbol("sender"),
				val: Address.fromString(sender).toScVal(),
			}),
			new xdr.ScMapEntry({
				key: xdr.ScVal.scvSymbol("amount"),
				val: nativeToScVal(amount, { type: "i128" }),
			}),
		]).toXDR("base64"),
	}
}

describe("Bell indexer idempotency (indexBellOnce + PGlite + local RPC)", () => {
	test("decodeDeposit and bellReceiptId distinguish multiple transfers in one tx_hash", () => {
		const config: BellConfig = {
			contractId,
			tokenId,
			startLedger,
			rpcUrl: "http://127.0.0.1:0",
		}
		const issuer = new Contract(tokenId)
		const first = decodeDeposit(
			{
				...makeTransferEvent("evt-1", 9_007_199_254_740_993n),
				contractId: issuer,
			},
			config,
		)
		const second = decodeDeposit(
			{ ...makeTransferEvent("evt-2", 25n), contractId: issuer },
			config,
		)
		expect(first?.amount).toBe("9007199254740993")
		expect(first?.projectId).toBe("7")
		expect(first?.amendmentId).toBe("8")
		expect(first?.receiptId).toBe(bellReceiptId(contractId, "evt-1"))
		expect(first?.receiptId).not.toBe(second?.receiptId)
	})

	test("same tx_hash produces distinct event-keyed rows, replays idempotently, and claims/refunds exact receipts", async () => {
		await withTestDb(async ({ sql }) => {
			let oldestLedger = startLedger
			let latestLedger = startLedger
			let events: Record<string, unknown>[] = [
				serializeEvent(makeTransferEvent("evt-1", 15n)),
				serializeEvent(makeTransferEvent("evt-2", 25n)),
				serializeEvent(makeTransferEvent("evt-3", 35n)),
			]

			const rpc = Bun.serve({
				hostname: "127.0.0.1",
				port: 0,
				async fetch(req) {
					const { method, id } = (await req.json()) as {
						method: string
						id: number
					}
					const result =
						method === "getHealth"
							? { status: "healthy", latestLedger, oldestLedger }
							: method === "getNetwork"
								? { passphrase: Networks.TESTNET, protocolVersion: 30 }
								: { latestLedger, oldestLedger, events, cursor: "end" }
					return Response.json({ jsonrpc: "2.0", id, result })
				},
			})

			const config: BellConfig = {
				contractId,
				tokenId,
				startLedger,
				rpcUrl: rpc.url.origin,
				allowHttp: true,
			}

			try {
				await indexBellOnce(sql, config)

				// Replay same events by clearing cursor: must stay idempotent
				await sql`DELETE FROM relayer_cursors WHERE contract_id = ${contractId}`
				await indexBellOnce(sql, config)

				const rows = await sql<
					{
						event_id: string
						receipt_id: string
						tx_hash: string
						amount: string
						status: string
					}[]
				>`
					SELECT event_id, receipt_id, tx_hash, amount_stroops::text AS amount, status
					FROM bell_deposits WHERE contract_id = ${contractId} ORDER BY event_id`
				expect(rows).toEqual([
					{
						event_id: "evt-1",
						receipt_id: bellReceiptId(contractId, "evt-1"),
						tx_hash: txHash,
						amount: "15",
						status: "review",
					},
					{
						event_id: "evt-2",
						receipt_id: bellReceiptId(contractId, "evt-2"),
						tx_hash: txHash,
						amount: "25",
						status: "review",
					},
					{
						event_id: "evt-3",
						receipt_id: bellReceiptId(contractId, "evt-3"),
						tx_hash: txHash,
						amount: "35",
						status: "review",
					},
				])

				// Claim evt-1 and refund evt-2 on next ledger; evt-3 must remain untouched
				latestLedger = startLedger + 1
				events = [
					makeClaimedEvent(
						"evt-claim-1",
						bellReceiptId(contractId, "evt-1"),
						15n,
						latestLedger,
					),
					makeRefundedEvent(
						"evt-refund-2",
						bellReceiptId(contractId, "evt-2"),
						25n,
						latestLedger,
					),
				]
				await indexBellOnce(sql, config)

				const after = await sql<{ event_id: string; status: string }[]>`
					SELECT event_id, status FROM bell_deposits WHERE contract_id = ${contractId} ORDER BY event_id`
				expect(after).toEqual([
					{ event_id: "evt-1", status: "claimed" },
					{ event_id: "evt-2", status: "refunded" },
					{ event_id: "evt-3", status: "review" },
				])

				// Retention gap must throw and NOT advance relayer_cursors.latest_ledger
				oldestLedger = startLedger + 5
				latestLedger = startLedger + 5
				await expect(indexBellOnce(sql, config)).rejects.toThrow("history gap")

				const [cursor] = await sql<{ latest_ledger: string }[]>`
					SELECT latest_ledger::text FROM relayer_cursors WHERE contract_id = ${contractId}`
				expect(Number(cursor?.latest_ledger)).toBe(startLedger + 1)
			} finally {
				rpc.stop(true)
			}
		})
	})

	test("failed DB write rolls back transaction and does not advance relayer_cursors", async () => {
		await withTestDb(async ({ sql }) => {
			const events = [serializeEvent(makeTransferEvent("evt-fail", 50n))]
			const rpc = Bun.serve({
				hostname: "127.0.0.1",
				port: 0,
				async fetch(req) {
					const { method, id } = (await req.json()) as {
						method: string
						id: number
					}
					const result =
						method === "getHealth"
							? {
									status: "healthy",
									latestLedger: startLedger,
									oldestLedger: startLedger,
								}
							: method === "getNetwork"
								? { passphrase: Networks.TESTNET, protocolVersion: 30 }
								: {
										latestLedger: startLedger,
										oldestLedger: startLedger,
										events,
										cursor: "end",
									}
					return Response.json({ jsonrpc: "2.0", id, result })
				},
			})

			const config: BellConfig = {
				contractId,
				tokenId,
				startLedger,
				rpcUrl: rpc.url.origin,
				allowHttp: true,
			}

			try {
				// Simulate a DB write failure on bell_deposits via a trigger
				await sql
					.unsafe(`
					CREATE OR REPLACE FUNCTION fail_bell_insert() RETURNS trigger AS $$
					BEGIN RAISE EXCEPTION 'simulated write failure'; END;
					$$ LANGUAGE plpgsql;
					CREATE TRIGGER trg_fail_bell BEFORE INSERT ON bell_deposits
					FOR EACH ROW EXECUTE FUNCTION fail_bell_insert();
				`)
					.simple()

				await expect(indexBellOnce(sql, config)).rejects.toThrow(
					"simulated write failure",
				)

				const cursors =
					await sql`SELECT latest_ledger FROM relayer_cursors WHERE contract_id = ${contractId}`
				expect(cursors).toHaveLength(0)
				const deposits =
					await sql`SELECT event_id FROM bell_deposits WHERE contract_id = ${contractId}`
				expect(deposits).toHaveLength(0)
			} finally {
				rpc.stop(true)
			}
		})
	})
})
