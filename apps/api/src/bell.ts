import type { SQL } from "bun"
import { bellConfig, bellRead, bellServer, type BellConfig } from "./bell-indexer"
import { jsonResponse, readJsonBody } from "./legacy-http"

export interface BellRoom {
	project_id: string
	chain_project_id: string | null
	chain_network: string
	contract_id: string | null
	status: string
	role: string | null
}

export interface BellIdentity {
	userId: string
	email: string
	wallets: string[]
}

interface ChainNode {
	id: bigint
	amount: bigint
	funded_amount: bigint
	status: [string]
}

interface ChainProject {
	funder: string
	token: string
	cancelled: boolean
	completed: boolean
	pending_amendment_id: bigint | null | undefined
}

const positive = (value: unknown): value is string => typeof value === "string" && /^[1-9]\d{0,38}$/.test(value)
const nodeId = (value: unknown): value is string => positive(value) && BigInt(value) < 1n << 64n

async function isCurrent(sql: SQL, config: BellConfig) {
	const [[cursor], health] = await Promise.all([
		sql`SELECT latest_ledger FROM relayer_cursors
			WHERE network = 'testnet' AND contract_id = ${config.contractId} AND updated_at > now() - interval '1 minute'`,
		bellServer(config).getHealth(),
	])
	return Number(cursor?.latest_ledger) >= health.latestLedger
}

export function createBellHandler(sql: SQL) {
	return async (req: Request, path: string, room: BellRoom, identity: BellIdentity): Promise<Response | undefined> => {
		const action = path === "bell/claim" || path === "bell/complete" || path === "bell/refund"
		if (path !== "bell" && !action) return
		if (req.method !== (action ? "POST" : "GET")) return jsonResponse(req, { error: "Method not allowed" }, 405)
		const config = bellConfig()
		const projectId = room.chain_project_id
		if (!config || !projectId || room.contract_id !== config.contractId || room.chain_network !== "testnet") {
			return jsonResponse(req, { error: "Bell is unavailable for this project" }, 409)
		}

		try {
			const { platform_admin: admin, usdc } = await bellRead(config, "get_config") as { platform_admin: string; usdc: string }
			if (usdc !== config.tokenId) throw new Error("Bell token does not match the contract configuration")
			const canOperate = identity.wallets.includes(admin)
			if (action ? !canOperate : !canOperate && room.role !== "business" && room.role !== "client") {
				return jsonResponse(req, { error: "Bell access denied" }, 403)
			}
			const [inSync, deposits, project, dashboard] = await Promise.all([
				isCurrent(sql, config),
				sql`SELECT event_id AS "eventId", receipt_id AS "receiptId", tx_hash AS "txHash", ledger::text, sender,
					amount_stroops::text AS "amountStroops", aid::text AS "amendmentId", status FROM bell_deposits
					WHERE network = 'testnet' AND contract_id = ${config.contractId} AND pid = ${projectId} AND verified
					ORDER BY ledger, event_id`,
				bellRead(config, "get_project", projectId) as Promise<ChainProject>,
				bellRead(config, "get_dashboard", projectId) as Promise<{ nodes: ChainNode[]; project_allocated: bigint }>,
			])
			const active = room.status === "active" && !project.cancelled && !project.completed
			const canClose = inSync && active && !project.pending_amendment_id && dashboard.project_allocated === 0n
				&& dashboard.nodes.length > 0 && dashboard.nodes.every((node) => node.status[0] === "Released")
				&& deposits.every((deposit) => deposit.status === "claimed" || deposit.status === "refunded")
			if (!action) return jsonResponse(req, { deposits, canClose, canOperate, inSync })
			if (!inSync || (!active && path !== "bell/refund")) {
				return jsonResponse(req, { error: "Wait for Bell synchronization and an active project" }, 409)
			}
			if (path === "bell/complete") {
				return canClose
					? jsonResponse(req, { method: "complete_project", projectId })
					: jsonResponse(req, { error: "Project settlement is incomplete" }, 409)
			}

			const parsed = await readJsonBody(req)
			if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)
			const deposit = deposits.find(({ eventId }) => eventId === parsed.data.eventId)
			if (path === "bell/refund") {
				if (!deposit?.receiptId || (deposit.status !== "detected" && deposit.status !== "review")) {
					return jsonResponse(req, { error: "Deposit is unavailable for refund" }, 409)
				}
				const { receiptId, sender, amountStroops } = deposit
				return jsonResponse(req, { method: "refund_deposit_receipt", projectId, receiptId, sender, amountStroops })
			}
			if (!deposit || deposit.status !== "detected" || deposit.sender !== project.funder || !deposit.receiptId) {
				return jsonResponse(req, { error: "Deposit is unavailable for claim" }, 409)
			}
			const { receiptId, amendmentId, amountStroops } = deposit
			if (amendmentId !== "0") {
				if (String(project.pending_amendment_id) !== amendmentId) return jsonResponse(req, { error: "Deposit requires operator review" }, 409)
				const amendment = await bellRead(config, "get_amendment", projectId, amendmentId) as { required_funding: bigint; funded_so_far: bigint }
				if (BigInt(amountStroops) > amendment.required_funding - amendment.funded_so_far) {
					return jsonResponse(req, { error: "Deposit exceeds the outstanding amendment balance" }, 409)
				}
				return jsonResponse(req, { method: "claim_amendment_deposit_receipt", projectId, receiptId, amendmentId, amountStroops, allocations: [] })
			}
			const allocations = parsed.data.allocations
			if (!Array.isArray(allocations) || allocations.length === 0 || allocations.length > 20) {
				return jsonResponse(req, { error: "Provide between 1 and 20 allocations" }, 400)
			}
			const seen = new Set<string>()
			let total = 0n
			for (const item of allocations) {
				if (!item || !nodeId(item.nodeId) || !positive(item.amountStroops) || seen.has(item.nodeId)) {
					return jsonResponse(req, { error: "Provide unique deliverables and positive amounts" }, 400)
				}
				const node = dashboard.nodes.find(({ id }) => String(id) === item.nodeId)
				const amount = BigInt(item.amountStroops)
				if (!node || node.status[0] !== "Draft" || amount > node.amount - node.funded_amount) {
					return jsonResponse(req, { error: "Allocation exceeds a deliverable's outstanding balance" }, 409)
				}
				seen.add(item.nodeId)
				total += amount
			}
			if (total !== BigInt(amountStroops)) {
				return jsonResponse(req, { error: "Allocations must match the verified deposit" }, 400)
			}
			return jsonResponse(req, { method: "claim_node_deposit_receipt", projectId, receiptId, amendmentId, amountStroops, allocations })
		} catch (error) {
			console.error("Bell action:", error)
			return jsonResponse(req, { error: "Stellar verification temporarily unavailable" }, 503)
		}
	}
}
