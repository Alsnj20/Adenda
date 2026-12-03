import type { SQL } from "bun"
import { decodeMuxId } from "@adenda/contracts"
import type { RpcPort, SacTransferEvent } from "../ports/rpc"
import { getCursor, setCursor } from "../db/repo-cursor"
import { upsertBellDeposit } from "../db/repo-disputes"

export type { SacTransferEvent };
export type { RpcPort };

/**
 * The worker only needs `RpcPort` plus an optional ledger bootstrap for a
 * fresh cursor; the real port (Slice B) is assignable as-is.
 */
export type BellRpcPort = RpcPort & {
	getLatestLedger?(): Promise<number>
}
/** Relayer cursor key for Bell deposit polling. */
export const BELL_CURSOR_KEY = "bell:sac"
/** Ledgers to look back when no cursor exists yet. */
export const BELL_CURSOR_LOOKBACK = 100
/** Default page size per poll iteration. */
export const BELL_DEFAULT_BATCH_LIMIT = 100

export interface PollStore {
	getCursor(key: string): Promise<number | null>
	setCursor(key: string, ledger: number): Promise<number>
	upsertDeposit(input: {
		txHash: string
		ledger: number
		pid: number
		aid: number
		muxId: string
		sender: string
		amountStroops: string
	}): Promise<unknown>
}

export interface PollOptions {
	usdc: string
	contractId: string
	batchLimit?: number
	fromLedger?: number
}

export interface PollResult {
	fromLedger: number
	maxLedger: number | null
	inserted: number
	skippedMalformed: number
	cursor: number | null
}

/** Decode a mux id into (pid, aid); null when out of u64 range. */
function decodeDepositParties(muxId: bigint): { pid: number; aid: number } | null {
	let parts: { pid: bigint; aid: bigint }
	try {
		parts = decodeMuxId(muxId)
	} catch {
		return null
	}
	if (parts.pid > BigInt(Number.MAX_SAFE_INTEGER) || parts.aid > BigInt(Number.MAX_SAFE_INTEGER)) {
		return null
	}
	return { pid: Number(parts.pid), aid: Number(parts.aid) }
}

export async function resolveStartLedger(
	rpc: BellRpcPort,
	store: PollStore,
	opts: PollOptions,
): Promise<number> {
	if (opts.fromLedger !== undefined) return opts.fromLedger
	const stored = await store.getCursor(BELL_CURSOR_KEY)
	if (stored !== null) return stored + 1
	if (rpc.getLatestLedger) {
		const latest = await rpc.getLatestLedger()
		return Math.max(1, latest - BELL_CURSOR_LOOKBACK)
	}
	return 1
}

/**
 * Single poll iteration: reads the cursor, fetches one page of SAC transfer
 * events, persists decodable rows idempotently (upsert by tx_hash), then
 * advances the cursor to the max ledger seen — only after a successful write.
 * Events with null mux id are skipped (malformed).
 */
export async function pollOnce(rpc: BellRpcPort, store: PollStore, opts: PollOptions): Promise<PollResult> {
	const batchLimit = opts.batchLimit ?? BELL_DEFAULT_BATCH_LIMIT
	const fromLedger = await resolveStartLedger(rpc, store, opts)
	const events = await rpc.getSacTransferEvents({
		contractId: opts.contractId,
		fromLedger,
		limit: batchLimit,
		usdc: opts.usdc,
	})
	let inserted = 0
	let skippedMalformed = 0
	let maxLedger: number | null = null
	for (const event of events) {
		if (event.ledger > (maxLedger ?? -1)) maxLedger = event.ledger
		if (event.toMuxedId === null) {
			skippedMalformed += 1
			continue
		}
		const parties = decodeDepositParties(event.toMuxedId)
		if (!parties) {
			skippedMalformed += 1
			continue
		}
		if (event.amount <= 0n) {
			skippedMalformed += 1
			continue
		}
		await store.upsertDeposit({
			aid: parties.aid,
			amountStroops: event.amount.toString(),
			ledger: event.ledger,
			muxId: event.toMuxedId.toString(),
			pid: parties.pid,
			sender: event.from,
			txHash: event.txHash,
		})
		inserted += 1
	}
	let cursor: number | null = null
	if (maxLedger !== null) {
		cursor = await store.setCursor(BELL_CURSOR_KEY, maxLedger)
	}
	return { cursor, fromLedger, inserted, maxLedger, skippedMalformed }
}

export function sqlStore(sql: SQL): PollStore {
	return {
		getCursor: (key) => getCursor(sql, key),
		setCursor: (key, ledger) => setCursor(sql, key, ledger),
		upsertDeposit: (input) => upsertBellDeposit(sql, input),
	}
}

/** Production entry: `poll(RpcPort, sql, { usdc, contractId, batchLimit })`. */
export function poll(rpc: BellRpcPort, sql: SQL, opts: PollOptions): Promise<PollResult> {
	return pollOnce(rpc, sqlStore(sql), opts)
}
