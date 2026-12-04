import type { SQL } from "bun"
import { sha256Hex } from "../lib/hash"
import { toIso } from "./index"
import type {
	BellDeposit,
	BellDepositStatus,
	DisputeAction,
	DisputeLog,
} from "./types"

interface DisputeRow {
	id: number | string
	pid: number | string
	nid: number | string
	actor: string
	action: string
	note: string
	evidence_uri: string
	evidence_hash: string
	created_at: Date | string
}

interface BellDepositRow {
	tx_hash: string
	ledger: number | string
	pid: number | string
	aid: number | string
	mux_id: string
	sender: string
	amount_stroops: string | number
	status: string
	detected_at: Date | string
	claimed_at: Date | string | null
}

function mapDispute(row: DisputeRow): DisputeLog {
	const action: DisputeAction =
		row.action === "deliver" ||
		row.action === "dispute" ||
		row.action === "resolve"
			? row.action
			: "deliver"
	return {
		id: Number(row.id),
		pid: Number(row.pid),
		nid: Number(row.nid),
		actor: row.actor,
		action,
		note: row.note,
		evidenceUri: row.evidence_uri ?? "",
		evidenceHash: row.evidence_hash,
		createdAt: toIso(row.created_at),
	}
}

function mapDeposit(row: BellDepositRow): BellDeposit {
	const status = mapBellDepositStatus(row.status)
	return {
		txHash: row.tx_hash,
		ledger: Number(row.ledger),
		pid: Number(row.pid),
		aid: Number(row.aid),
		muxId: row.mux_id,
		sender: row.sender,
		amountStroops: String(row.amount_stroops),
		status,
		detectedAt: toIso(row.detected_at),
		claimedAt: row.claimed_at ? toIso(row.claimed_at) : null,
	}
}

export function mapBellDepositStatus(status: string): BellDepositStatus {
	return status === "claimed" ||
		status === "failed" ||
		status === "review" ||
		status === "refunded"
		? status
		: "detected"
}

export async function listDisputes(
	sql: SQL,
	pid: number,
): Promise<DisputeLog[]> {
	const rows = (await sql`
		SELECT id, pid, nid, actor, action, note, evidence_uri, evidence_hash, created_at
		FROM dispute_logs
		WHERE pid = ${pid}
		ORDER BY created_at ASC, id ASC
	`) as DisputeRow[]
	return rows.map(mapDispute)
}

export async function insertDispute(
	sql: SQL,
	input: {
		pid: number
		nid: number
		actor: string
		action: DisputeAction
		note: string
		evidenceUri?: string
		stellarTxHash?: string
	},
): Promise<DisputeLog> {
	const evidenceUri = input.evidenceUri ?? ""
	const evidenceHash = sha256Hex({
		pid: input.pid,
		nid: input.nid,
		actor: input.actor,
		action: input.action,
		note: input.note,
		evidenceUri,
	})
	const rows = (await sql`
		INSERT INTO dispute_logs (pid, nid, actor, action, note, evidence_uri, evidence_hash, stellar_tx_hash)
		VALUES (${input.pid}, ${input.nid}, ${input.actor}, ${input.action}, ${input.note}, ${evidenceUri}, ${evidenceHash}, ${input.stellarTxHash ?? null})
		ON CONFLICT (pid, nid, action, stellar_tx_hash) WHERE stellar_tx_hash IS NOT NULL DO NOTHING
		RETURNING id, pid, nid, actor, action, note, evidence_uri, evidence_hash, created_at
	`) as DisputeRow[]
	const [saved] = rows.length
		? rows
		: await sql<DisputeRow[]>`
		SELECT id, pid, nid, actor, action, note, evidence_uri, evidence_hash, created_at FROM dispute_logs
		WHERE pid = ${input.pid} AND nid = ${input.nid} AND action = ${input.action} AND stellar_tx_hash = ${input.stellarTxHash}`
	if (!saved) throw new Error("Failed to insert dispute log")
	return mapDispute(saved)
}

export async function listBellDeposits(
	sql: SQL,
	pid: number,
	contract = "legacy",
): Promise<BellDeposit[]> {
	const rows = (await sql`
		SELECT tx_hash, ledger, pid, aid, mux_id, sender, amount_stroops, status, detected_at, claimed_at
		FROM bell_deposits
		WHERE pid = ${pid} AND contract_id = ${contract} AND network = 'testnet'
		ORDER BY ledger DESC, detected_at DESC
	`) as BellDepositRow[]
	return rows.map(mapDeposit)
}
