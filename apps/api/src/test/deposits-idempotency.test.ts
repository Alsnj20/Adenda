import { describe, expect, test } from "bun:test"
import { encodeMuxId } from "@adenda/contracts"
import { FakeRpcPort, type SacTransferEvent } from "../ports/rpc"
import { getCursor } from "../db/repo-cursor"
import { listBellDeposits } from "../db/repo-disputes"
import { BELL_CURSOR_KEY, pollOnce, sqlStore } from "../worker/poll"
import { withTestDb, type TestDb } from "./harness"

const USDC = "CUSDC"
const CONTRACT = "CBELL"
const PID = 11
const AID = 3

function transfer(txHash: string, ledger: number): SacTransferEvent {
	return {
		txHash,
		ledger,
		to: CONTRACT,
		toMuxedId: encodeMuxId(BigInt(PID), BigInt(AID)),
		from: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
		amount: 2_500_000n,
	}
}

async function depositCount(testDb: TestDb): Promise<number> {
	return (await listBellDeposits(testDb.sql, PID)).length
}

describe("deposit idempotency (worker pollOnce + real PGlite)", () => {
	test("same tx twice = one row; cursor lands on max ledger", async () => {
		await withTestDb(async (testDb) => {
			const event = transfer("tx_dup_001", 500)
			const rpc = new FakeRpcPort([[event], [event]])
			const store = sqlStore(testDb.sql)

			const first = await pollOnce(rpc, store, {
				batchLimit: 100,
				contractId: CONTRACT,
				usdc: USDC,
			})
			expect(first.inserted).toBe(1)
			expect(first.cursor).toBe(500)
			expect(await depositCount(testDb)).toBe(1)
			expect(await getCursor(testDb.sql, BELL_CURSOR_KEY)).toBe(500)

			const second = await pollOnce(rpc, store, {
				batchLimit: 100,
				contractId: CONTRACT,
				usdc: USDC,
			})
			expect(second.fromLedger).toBe(501)
			// Second page replays the same tx: upsert keeps exactly one row.
			expect(await depositCount(testDb)).toBe(1)
			const deposits = await listBellDeposits(testDb.sql, PID)
			expect(deposits[0]?.amountStroops).toBe("2500000")
			expect(deposits[0]?.aid).toBe(AID)
		})
	})

	test("empty page does not move the cursor", async () => {
		await withTestDb(async (testDb) => {
			const rpc = new FakeRpcPort([[]])
			const store = sqlStore(testDb.sql)
			const result = await pollOnce(rpc, store, {
				batchLimit: 100,
				contractId: CONTRACT,
				fromLedger: 42,
				usdc: USDC,
			})
			expect(result.inserted).toBe(0)
			expect(result.cursor).toBeNull()
			expect(await getCursor(testDb.sql, BELL_CURSOR_KEY)).toBeNull()
		})
	})

	test("cursor advances only on success: failed write leaves cursor untouched", async () => {
		await withTestDb(async (testDb) => {
			const rpc = new FakeRpcPort([[transfer("tx_boom_001", 777)]])
			const store = sqlStore(testDb.sql)
			const failing = {
				...store,
				upsertDeposit: async (): Promise<never> => {
					throw new Error("simulated persistence failure")
				},
			}
			await expect(
				pollOnce(rpc, failing, {
					batchLimit: 100,
					contractId: CONTRACT,
					fromLedger: 1,
					usdc: USDC,
				}),
			).rejects.toThrow("simulated persistence failure")
			expect(await getCursor(testDb.sql, BELL_CURSOR_KEY)).toBeNull()
			expect(await depositCount(testDb)).toBe(0)
		})
	})
})
