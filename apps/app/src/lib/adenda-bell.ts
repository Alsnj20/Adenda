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

const MAX_U32 = (1n << 32n) - 1n
const MAX_U64 = (1n << 64n) - 1n
const MASK_U32 = 0xffffffffn

export interface BellPushDeposit {
	id: string
	ledger: number
	ledgerClosedAt: string
	txHash: string
	from: string
	amount: bigint
	muxId: bigint
}

export interface BuildBellPushTransferParams {
	rpcUrl: string
	networkPassphrase: string
	usdcContractId: string
	fromAddress: string
	muxedContractAddress: string
	amount: bigint
	allowHttp?: boolean
}

export interface FetchBellPushDepositsParams {
	rpcUrl: string
	usdcContractId: string
	adendaContractId: string
	pid: bigint
	aid: bigint
	startLedger?: number
	allowHttp?: boolean
}

/**
 * Pack `(pid, aid)` into a 64-bit CAP-84 muxed contract ID:
 * `muxId = (pid << 32n) | (aid & 0xffffffffn)`.
 * Both `pid` and `aid` must be in `[0, 2^32 - 1]`.
 */
export function encodeMuxId(pid: bigint, aid: bigint): bigint {
	if (pid < 0n || pid > MAX_U32) {
		throw new RangeError(`pid out of u32 range: ${pid.toString()}`)
	}
	if (aid < 0n || aid > MAX_U32) {
		throw new RangeError(`aid out of u32 range: ${aid.toString()}`)
	}
	return (pid << 32n) | (aid & MASK_U32)
}

/**
 * Unpack a 64-bit CAP-84 muxed contract ID back into `{ pid, aid }`.
 */
export function decodeMuxId(muxId: bigint): { pid: bigint; aid: bigint } {
	if (muxId < 0n || muxId > MAX_U64) {
		throw new RangeError(`muxId out of u64 range: ${muxId.toString()}`)
	}
	return {
		pid: muxId >> 32n,
		aid: muxId & MASK_U32,
	}
}

/**
 * Derive a Stellar Protocol 30 / CAP-84 muxed contract address (`W…`)
 * from a base contract address (`C…`) and `(pid, aid)`.
 */
export function deriveMuxedContractAddress(
	contractId: string,
	pid: bigint,
	aid: bigint,
): string {
	if (!StrKey.isValidContract(contractId)) {
		throw new Error(`Invalid Stellar contract ID (expected C…): "${contractId}"`)
	}
	const muxId = encodeMuxId(pid, aid)
	const contractBytes = StrKey.decodeContract(contractId)
	const payload = new Uint8Array(40)
	payload.set(contractBytes, 0)
	new DataView(payload.buffer, payload.byteOffset, payload.byteLength).setBigUint64(
		32,
		muxId,
		false,
	)
	return StrKey.encodeMuxedContract(payload)
}

/**
 * Decode a CAP-84 muxed contract address (`W…`) into its underlying `C…` contract ID
 * and unpacked `{ pid, aid, muxId }`.
 */
export function decodeMuxedContractAddress(muxedAddress: string): {
	contractId: string
	muxId: bigint
	pid: bigint
	aid: bigint
} {
	if (!isValidMuxedContractAddress(muxedAddress)) {
		throw new Error(
			`Invalid Stellar muxed contract address (expected W…): "${muxedAddress}"`,
		)
	}
	const raw = StrKey.decodeMuxedContract(muxedAddress)
	const contractBytes = raw.subarray(0, 32)
	const muxId = new DataView(
		raw.buffer,
		raw.byteOffset,
		raw.byteLength,
	).getBigUint64(32, false)
	const { pid, aid } = decodeMuxId(muxId)
	return {
		contractId: StrKey.encodeContract(contractBytes),
		muxId,
		pid,
		aid,
	}
}

/**
 * Validate whether a string is a syntactically valid CAP-84 muxed contract StrKey (`W…`).
 */
export function isValidMuxedContractAddress(addr: string): boolean {
	return typeof addr === "string" && StrKey.isValidMuxedContract(addr)
}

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
