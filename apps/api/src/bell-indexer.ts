import {
	Account,
	BASE_FEE,
	Contract,
	Networks,
	nativeToScVal,
	rpc,
	scValToNative,
	TransactionBuilder,
} from "@stellar/stellar-sdk"
import type { SQL } from "bun"
import { sha256Hex } from "./lib/hash"

export interface BellConfig {
	contractId: string
	tokenId: string
	startLedger: number
	rpcUrl: string
	batchLimit?: number
	allowHttp?: boolean
}

const network = "testnet"
const simulationAccount =
	"GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF"
const pageSize = 200

export function bellConfig(): BellConfig | null {
	const startRaw = process.env.BELL_START_LEDGER?.trim()
	const contractId =
		process.env.BELL_CONTRACT_ID?.trim() ||
		process.env.PUBLIC_ADENDA_CONTRACT_ID?.trim()
	const tokenId =
		process.env.USDC_SAC?.trim() || process.env.PUBLIC_USDC_CONTRACT_ID?.trim()
	if (!contractId || !tokenId) return null
	const startLedger = startRaw ? Number(startRaw) : 0
	if (
		!Number.isSafeInteger(startLedger) ||
		startLedger < 0 ||
		(startRaw && startLedger === 0)
	) {
		throw new Error(
			"Bell requires a contract, token and positive deployment ledger",
		)
	}
	const rpcUrl =
		process.env.SOROBAN_RPC_URL?.trim() ||
		process.env.STELLAR_RPC_URL?.trim() ||
		process.env.PUBLIC_STELLAR_RPC_URL?.trim() ||
		"https://soroban-testnet.stellar.org"
	const parsedBatch = Number(process.env.BELL_BATCH_LIMIT?.trim())
	const batchLimit =
		Number.isSafeInteger(parsedBatch) && parsedBatch > 0 ? parsedBatch : 100
	return { contractId, tokenId, startLedger, rpcUrl, batchLimit }
}

export function bellReceiptId(contractId: string, eventId: string): string {
	return sha256Hex(`${network}:${contractId}:${eventId}`)
}

export function bellServer(config: BellConfig) {
	return new rpc.Server(config.rpcUrl, { allowHttp: config.allowHttp })
}

export async function bellRead(
	config: BellConfig,
	method: string,
	...ids: string[]
): Promise<unknown> {
	const contract = new Contract(config.contractId)
	const tx = new TransactionBuilder(new Account(simulationAccount, "0"), {
		fee: BASE_FEE,
		networkPassphrase: Networks.TESTNET,
	})
		.addOperation(
			contract.call(
				method,
				...ids.map((id) => nativeToScVal(BigInt(id), { type: "u64" })),
			),
		)
		.setTimeout(30)
		.build()
	const result = await bellServer(config).simulateTransaction(tx)
	if (!rpc.Api.isSimulationSuccess(result) || !result.result)
		throw new Error(`Stellar could not verify ${method}`)
	return scValToNative(result.result.retval)
}

export function decodeDeposit(
	event: rpc.Api.EventResponse,
	config: BellConfig,
) {
	if (
		event.inSuccessfulContractCall === false ||
		event.contractId?.contractId() !== config.tokenId
	)
		return null
	const [kind, sender, vault] = event.topic.map((topic) => scValToNative(topic))
	if (
		kind !== "transfer" ||
		vault !== config.contractId ||
		typeof sender !== "string"
	)
		return null
	const data = scValToNative(event.value)
	const amount = typeof data === "bigint" ? data : data?.amount
	const id = data?.to_muxed_id
	if (typeof amount !== "bigint" || amount <= 0n) return null
	const mux = typeof id === "bigint" && id >= 0n && id < 1n << 64n ? id : 0n
	const projectId = mux >> 32n
	return {
		projectId: String(projectId),
		amendmentId: String(mux & 0xffffffffn),
		muxId: String(mux),
		sender,
		amount: String(amount),
		receiptId: bellReceiptId(config.contractId, event.id),
	}
}

async function ledgerRange(
	server: rpc.Server,
	config: BellConfig,
	start: number,
	end: number,
) {
	const filters: rpc.Api.EventFilter[] = [
		{ type: "contract", contractIds: [config.contractId, config.tokenId] },
	]
	const events: rpc.Api.EventResponse[] = []
	let page = await server.getEvents({
		filters,
		startLedger: start,
		endLedger: end,
		limit: pageSize,
	})
	while (true) {
		events.push(
			...page.events.filter(
				(event) =>
					event.ledger >= start &&
					event.ledger < end &&
					event.inSuccessfulContractCall !== false,
			),
		)
		if (
			page.events.length < pageSize ||
			page.events.some((event) => event.ledger >= end)
		)
			return events
		const next = await server.getEvents({
			filters,
			cursor: page.cursor,
			limit: pageSize,
		})
		if (next.cursor === page.cursor && next.events.length > 0)
			throw new Error("Stellar RPC did not advance the event cursor")
		page = next
	}
}

export async function indexBellOnce(sql: SQL, config: BellConfig) {
	const server = bellServer(config)
	const [health, chain] = await Promise.all([
		server.getHealth(),
		server.getNetwork(),
	])
	if (chain.passphrase !== Networks.TESTNET)
		throw new Error("Bell RPC must be Stellar Testnet")
	const [current] =
		await sql`SELECT latest_ledger FROM relayer_cursors WHERE network = ${network} AND contract_id = ${config.contractId}`
	const checkpoint = Number(current?.latest_ledger ?? 0)
	const start = checkpoint
		? checkpoint + 1
		: config.startLedger || health.latestLedger
	if (start < health.oldestLedger)
		throw new Error(`Bell event history gap at ledger ${start}`)
	if (start > health.latestLedger) return
	const window = config.batchLimit ?? 100
	const end = Math.min(health.latestLedger + 1, start + window)
	const events = await ledgerRange(server, config, start, end)
	const receipts = new Map<
		string,
		NonNullable<ReturnType<typeof decodeDeposit>>
	>()
	const funders = new Map<string, string | null>()
	for (const event of events) {
		const deposit = decodeDeposit(event, config)
		if (!deposit) continue
		receipts.set(event.id, deposit)
		if (funders.has(deposit.projectId)) continue
		const [room] =
			await sql`SELECT 1 FROM projects WHERE chain_network = ${network} AND contract_id = ${config.contractId} AND chain_project_id = ${deposit.projectId}`
		if (room) {
			const project = (await bellRead(
				config,
				"get_project",
				deposit.projectId,
			)) as { funder: string; token: string }
			if (project.token !== config.tokenId)
				throw new Error("Project token does not match the indexed SAC")
			funders.set(deposit.projectId, project.funder)
		} else funders.set(deposit.projectId, null)
	}

	await sql.begin(async (tx) => {
		await tx`INSERT INTO relayer_cursors (network, contract_id) VALUES (${network}, ${config.contractId}) ON CONFLICT DO NOTHING`
		const [locked] =
			await tx`SELECT latest_ledger FROM relayer_cursors WHERE network = ${network} AND contract_id = ${config.contractId} FOR UPDATE`
		if (!locked || Number(locked.latest_ledger) !== checkpoint) return
		for (const event of events) {
			const deposit = receipts.get(event.id)
			if (!deposit && event.contractId?.contractId() !== config.contractId)
				continue
			const [kind, pid, receipt] = event.topic.map((topic) =>
				scValToNative(topic),
			)
			if (typeof kind !== "string") continue
			const data = scValToNative(event.value)
			const payload = JSON.stringify({ pid, data }, (_key, value) =>
				typeof value === "bigint" ? String(value) : value,
			)
			await tx`INSERT INTO chain_events (network, contract_id, event_id, transaction_hash, ledger, event_type, payload)
				VALUES (${network}, ${config.contractId}, ${event.id}, ${event.txHash}, ${event.ledger}, ${kind}, ${payload}::text::jsonb)
				ON CONFLICT DO NOTHING`
			if (deposit) {
				await tx`INSERT INTO bell_deposits
					(network, contract_id, event_id, tx_hash, transaction_hash, ledger, pid, aid, mux_id, sender, amount_stroops, verified, receipt_id, status)
					VALUES (${network}, ${config.contractId}, ${event.id}, ${event.txHash}, ${event.txHash}, ${event.ledger},
						${deposit.projectId}, ${deposit.amendmentId}, ${deposit.muxId}, ${deposit.sender}, ${deposit.amount}, true, ${deposit.receiptId},
						CASE WHEN ${funders.get(deposit.projectId) === deposit.sender} AND EXISTS (SELECT 1 FROM projects
							WHERE chain_network = ${network} AND contract_id = ${config.contractId}
							AND chain_project_id = ${deposit.projectId} AND status = 'active') THEN 'detected' ELSE 'review' END)
					ON CONFLICT DO NOTHING`
			} else if (
				kind === "deposit_claimed" &&
				typeof pid === "bigint" &&
				receipt instanceof Uint8Array
			) {
				await tx`UPDATE bell_deposits SET status = 'claimed', claimed_at = now()
					WHERE network = ${network} AND contract_id = ${config.contractId}
					AND receipt_id = ${Buffer.from(receipt).toString("hex")} AND pid = ${String(pid)}
					AND aid = ${String(data.amendment_id)} AND amount_stroops = ${String(data.amount)} AND verified`
			} else if (
				kind === "deposit_refunded" &&
				typeof pid === "bigint" &&
				receipt instanceof Uint8Array
			) {
				await tx`UPDATE bell_deposits SET status = 'refunded'
					WHERE network = ${network} AND contract_id = ${config.contractId}
					AND receipt_id = ${Buffer.from(receipt).toString("hex")} AND pid = ${String(pid)}
					AND sender = ${String(data.sender)} AND amount_stroops = ${String(data.amount)} AND verified`
			} else if (
				(kind === "project_completed" || kind === "project_cancelled") &&
				typeof pid === "bigint"
			) {
				const status = kind === "project_completed" ? "completed" : "cancelled"
				await tx`UPDATE projects SET status = ${status}, completed_at = CASE WHEN ${status} = 'completed'
					THEN ${event.ledgerClosedAt}::timestamptz END
					WHERE chain_network = ${network} AND contract_id = ${config.contractId} AND chain_project_id = ${String(pid)}
					AND status = 'active'`
			}
		}
		await tx`UPDATE relayer_cursors SET latest_ledger = ${end - 1}, oldest_ledger = ${health.oldestLedger}, updated_at = now()
			WHERE network = ${network} AND contract_id = ${config.contractId}`
	})
}
