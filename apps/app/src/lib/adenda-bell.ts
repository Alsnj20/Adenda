import {
	Address,
	BASE_FEE,
	Contract,
	StrKey,
	TransactionBuilder,
	nativeToScVal,
	rpc,
	scValToNative,
} from "@stellar-scaffold/app-lib/sdk"
import {
	encodeMuxId,
	isValidMuxedContractAddress,
} from "@adenda/contracts/mux"
import type {
	BellPushDeposit,
	BuildBellPushTransferParams,
	FetchBellPushDepositsParams,
} from "@adenda/contracts/mux"

// Single ownership for the CAP-84 mux helpers lives in
// `@adenda/contracts/mux` (moved verbatim from here). Re-exported so
// existing imports keep working.
export {
	decodeMuxId,
	decodeMuxedContractAddress,
	deriveMuxedContractAddress,
	encodeMuxId,
	isValidMuxedContractAddress,
} from "@adenda/contracts/mux"
export type {
	BellPushDeposit,
	BuildBellPushTransferParams,
	FetchBellPushDepositsParams,
} from "@adenda/contracts/mux"

/**
 * Build and prepare a Soroban SAC `transfer(from, to: W…, amount: i128)` transaction
 * via Stellar RPC, returning the prepared XDR string ready for Freighter signing.
 */
export async function buildBellPushTransferXdr(
	params: BuildBellPushTransferParams,
): Promise<string> {
	const {
		rpcUrl,
		networkPassphrase,
		usdcContractId,
		fromAddress,
		muxedContractAddress,
		amount,
		allowHttp,
	} = params

	if (!StrKey.isValidContract(usdcContractId)) {
		throw new Error(`Invalid USDC SAC contract ID: "${usdcContractId}"`)
	}
	if (!isValidMuxedContractAddress(muxedContractAddress)) {
		throw new Error(
			`Invalid Bell muxed contract address (W…): "${muxedContractAddress}"`,
		)
	}
	if (amount <= 0n) {
		throw new Error("Transfer amount must be positive")
	}

	const server = new rpc.Server(rpcUrl, { allowHttp: Boolean(allowHttp) })
	const sourceAccount = await server.getAccount(fromAddress)
	const usdc = new Contract(usdcContractId)

	const tx = new TransactionBuilder(sourceAccount, {
		fee: BASE_FEE,
		networkPassphrase,
	})
		.addOperation(
			usdc.call(
				"transfer",
				Address.fromString(fromAddress).toScVal(),
				Address.fromString(muxedContractAddress).toScVal(),
				nativeToScVal(amount, { type: "i128" }),
			),
		)
		.setTimeout(180)
		.build()

	const prepared = await server.prepareTransaction(tx)
	return prepared.toXDR()
}

function toBigIntOrNull(value: unknown): bigint | null {
	if (typeof value === "bigint") return value
	if (typeof value === "number" && Number.isInteger(value)) return BigInt(value)
	if (typeof value === "string" && /^\d+$/.test(value)) return BigInt(value)
	return null
}

/**
 * Poll Stellar RPC `getEvents` for USDC SAC `transfer` events targeting
 * `adendaContractId` with `to_muxed_id === encodeMuxId(pid, aid)`.
 */
export async function fetchBellPushDeposits(
	params: FetchBellPushDepositsParams,
): Promise<BellPushDeposit[]> {
	const {
		rpcUrl,
		usdcContractId,
		adendaContractId,
		pid,
		aid,
		startLedger,
		allowHttp,
	} = params

	if (!usdcContractId || !adendaContractId) {
		return []
	}

	const targetMuxId = encodeMuxId(pid, aid)
	const server = new rpc.Server(rpcUrl, { allowHttp: Boolean(allowHttp) })

	let effectiveStartLedger = startLedger
	if (effectiveStartLedger == null) {
		const latest = await server.getLatestLedger()
		effectiveStartLedger = Math.max(1, latest.sequence - 5_000)
	}

	const response = await server.getEvents({
		startLedger: effectiveStartLedger,
		filters: [
			{
				type: "contract",
				contractIds: [usdcContractId],
			},
		],
		limit: 100,
	})

	const deposits: BellPushDeposit[] = []

	for (const event of response.events ?? []) {
		try {
			const topics = (event.topic ?? []).map((t) => scValToNative(t))
			if (topics[0] !== "transfer") continue
			const from = typeof topics[1] === "string" ? topics[1] : ""
			const to = typeof topics[2] === "string" ? topics[2] : ""
			if (to !== adendaContractId) continue

			const data = scValToNative(event.value) as unknown
			if (!data || typeof data !== "object") continue
			const record = data as Record<string, unknown>

			const muxId = toBigIntOrNull(record.to_muxed_id)
			if (muxId === null || muxId !== targetMuxId) continue

			const amount = toBigIntOrNull(record.amount)
			if (amount === null || amount <= 0n) continue

			deposits.push({
				id: event.id,
				ledger: event.ledger,
				ledgerClosedAt: event.ledgerClosedAt,
				txHash: event.txHash,
				from,
				amount,
				muxId,
			})
		} catch {
			// Skip malformed or unrelated SAC events
		}
	}

	return deposits
}
