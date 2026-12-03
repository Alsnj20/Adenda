import type { SQL } from "bun"
import { markDepositClaimed } from "../db/repo-disputes"
import type { FundsLockedTotal } from "./rpc-events"

export interface DetectedDeposit {
	txHash: string
	ledger: number
	pid: number
	aid: number
	amountStroops: bigint
}

export interface ReconcileStore {
	listDetectedByParty(pid: number, aid: number): Promise<DetectedDeposit[]>
	markClaimed(txHash: string): Promise<void>
}

/**
 * Pure matching: per (pid, aid), the on-chain FundsLocked total covers
 * detected rows FIFO (oldest ledger first). A row is claimed only when it
 * fits entirely within the remaining total. Returns tx hashes to claim.
 */
export function matchClaims(detected: DetectedDeposit[], lockedTotals: FundsLockedTotal[]): string[] {
	const totals = new Map<string, bigint>()
	for (const total of lockedTotals) {
		totals.set(`${total.pid}:${total.aid}`, total.totalStroops)
	}
	const byParty = new Map<string, DetectedDeposit[]>()
	for (const row of detected) {
		const key = `${row.pid}:${row.aid}`
		const group = byParty.get(key)
		if (group) group.push(row)
		else byParty.set(key, [row])
	}
	const claimable: string[] = []
	for (const [key, group] of byParty) {
		let remaining = totals.get(key) ?? 0n
		group.sort((a, b) => a.ledger - b.ledger || (a.txHash < b.txHash ? -1 : 1))
		for (const row of group) {
			if (row.amountStroops <= 0n) continue
			// Strict FIFO prefix: the on-chain total covers the oldest rows first;
			// the first row that does not fit stops the walk for this party.
			if (row.amountStroops > remaining) break
			remaining -= row.amountStroops
			claimable.push(row.txHash)
		}
	}
	return claimable
}

export interface ReconcileResult {
	parties: number
	claimed: string[]
}

/**
 * Reconcile one pass: for each (pid, aid) with a locked total, list detected
 * rows, match FIFO, and mark covered rows claimed. Pure matching lives in
 * `matchClaims`; this only performs the marking side effects.
 */
export async function reconcileOnce(
	store: ReconcileStore,
	parties: Array<{ pid: number; aid: number }>,
	lockedTotals: FundsLockedTotal[],
): Promise<ReconcileResult> {
	const wanted = new Set(parties.map((p) => `${p.pid}:${p.aid}`))
	const detected: DetectedDeposit[] = []
	for (const party of parties) {
		detected.push(...(await store.listDetectedByParty(party.pid, party.aid)))
	}
	const totals = lockedTotals.filter((t) => wanted.has(`${t.pid}:${t.aid}`))
	const claimed = matchClaims(detected, totals)
	for (const txHash of claimed) {
		await store.markClaimed(txHash)
	}
	return { claimed, parties: parties.length }
}

function sqlReconcileStore(sql: SQL): ReconcileStore {
	return {
		async listDetectedByParty(pid, aid) {
			const rows = (await sql`
				SELECT tx_hash, ledger, pid, aid, amount_stroops
				FROM bell_deposits
				WHERE pid = ${pid} AND aid = ${aid} AND status = 'detected'
				ORDER BY ledger ASC, tx_hash ASC
			`) as Array<{
				tx_hash: string
				ledger: number | string
				pid: number | string
				aid: number | string
				amount_stroops: string | number
			}>
			return rows.map((row) => ({
				aid: Number(row.aid),
				amountStroops: BigInt(String(row.amount_stroops)),
				ledger: Number(row.ledger),
				pid: Number(row.pid),
				txHash: row.tx_hash,
			}))
		},
		async markClaimed(txHash) {
			await markDepositClaimed(sql, txHash)
		},
	}
}

/** Production entry: reconcile detected rows against on-chain locked totals. */
export function reconcile(
	sql: SQL,
	parties: Array<{ pid: number; aid: number }>,
	lockedTotals: FundsLockedTotal[],
): Promise<ReconcileResult> {
	return reconcileOnce(sqlReconcileStore(sql), parties, lockedTotals)
}
