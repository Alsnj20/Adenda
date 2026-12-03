import { createPgPool } from "../db"
import { StellarRpcPort } from "../ports/rpc"
import { BELL_DEFAULT_BATCH_LIMIT, poll, resolveStartLedger, sqlStore } from "./poll"
import { reconcile } from "./reconcile"
import { createSorobanEventsReader, fetchFundsLockedTotals } from "./rpc-events"

const POLL_INTERVAL_MS = 15_000
const RECONCILE_EVERY_POLLS = 4

function requiredEnv(name: string): string {
	const value = process.env[name]?.trim()
	if (!value) throw new Error(`[bell-relayer] missing required env ${name}`)
	return value
}

function optionalInt(name: string, fallback: number): number {
	const raw = process.env[name]?.trim()
	if (!raw) return fallback
	const parsed = Number(raw)
	return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback
}

function sleep(ms: number): Promise<void> {
	const { promise, resolve } = Promise.withResolvers<void>()
	setTimeout(resolve, ms)
	return promise
}

async function main(): Promise<void> {
	const usdc = requiredEnv("USDC_SAC")
	const contractId = requiredEnv("BELL_CONTRACT_ID")
	const rpcUrl = process.env.SOROBAN_RPC_URL?.trim() || "https://soroban-testnet.stellar.org"
	const batchLimit = optionalInt("BELL_BATCH_LIMIT", BELL_DEFAULT_BATCH_LIMIT)
	const pollIntervalMs = optionalInt("BELL_POLL_INTERVAL_MS", POLL_INTERVAL_MS)
	const partiesRaw = process.env.BELL_PARTIES?.trim() ?? ""
	const parties = partiesRaw
		.split(",")
		.map((chunk) => chunk.trim())
		.filter(Boolean)
		.map((chunk) => {
			const [pidRaw, aidRaw] = chunk.split(":")
			return { aid: Number(aidRaw), pid: Number(pidRaw) }
		})
		.filter((p) => Number.isSafeInteger(p.pid) && Number.isSafeInteger(p.aid))

	const sql = createPgPool()
	const rpc = new StellarRpcPort(rpcUrl)
	const eventsReader = createSorobanEventsReader(rpcUrl)
	let iteration = 0
	console.log(
		`[bell-relayer] polling every ${pollIntervalMs}ms (contract ${contractId}, parties: ${parties.length})`,
	)
	for (;;) {
		iteration += 1
		try {
			const result = await poll(rpc, sql, { batchLimit, contractId, usdc })
			console.log(
				`[bell-relayer] poll #${iteration}: from=${result.fromLedger} inserted=${result.inserted} malformed=${result.skippedMalformed} cursor=${result.cursor ?? "unchanged"}`,
			)
			if (parties.length > 0 && iteration % RECONCILE_EVERY_POLLS === 0) {
				const reconcileFrom = await resolveStartLedger(rpc, sqlStore(sql), { usdc, contractId })
				const totals = await fetchFundsLockedTotals(eventsReader, {
					contractId,
					fromLedger: reconcileFrom,
					limit: 100,
				})
				const reconciled = await reconcile(sql, parties, totals)
				console.log(`[bell-relayer] reconcile #${iteration}: claimed=${reconciled.claimed.length}`)
			}
		} catch (error) {
			console.error(`[bell-relayer] iteration #${iteration} failed:`, error)
		}
		await sleep(pollIntervalMs)
	}
}

if (import.meta.main) {
	await main()
}
