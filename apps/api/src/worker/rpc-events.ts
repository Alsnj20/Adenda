import { scValToNative, xdr } from "@stellar/stellar-sdk"

export interface FundsLockedTotal {
	pid: number
	aid: number
	/** Total stroops locked on-chain for this (pid, aid). */
	totalStroops: bigint
}

export interface ContractEventsReader {
	getFundsLockedEvents(input: {
		contractId: string
		fromLedger: number
		limit: number
	}): Promise<Array<{ ledger: number; pid: number; aid: number; amount: bigint }>>
}

/**
 * Parse raw Soroban `getEvents` entries for the `funds_locked(pid, aid, amount)`
 * topic shape into per-event totals. Unknown topics are skipped.
 */
export function parseFundsLockedEntries(entries: Array<{ topic: unknown[]; value: unknown }>): FundsLockedTotal[] {
	const totals = new Map<string, FundsLockedTotal>()
	for (const entry of entries) {
		const [tag, pidRaw, aidRaw] = entry.topic
		if (tag !== "funds_locked") continue
		const pid = Number(pidRaw)
		const aid = Number(aidRaw)
		if (!Number.isSafeInteger(pid) || !Number.isSafeInteger(aid)) continue
		const amount = typeof entry.value === "bigint" ? entry.value : BigInt(String(entry.value ?? 0))
		if (amount <= 0n) continue
		const key = `${pid}:${aid}`
		const existing = totals.get(key)
		totals.set(key, {
			aid,
			pid,
			totalStroops: (existing?.totalStroops ?? 0n) + amount,
		})
	}
	return [...totals.values()]
}

/** Aggregate one page of FundsLocked events into per-(pid, aid) totals. */
export async function fetchFundsLockedTotals(
	reader: ContractEventsReader,
	input: { contractId: string; fromLedger: number; limit: number },
): Promise<FundsLockedTotal[]> {
	const events = await reader.getFundsLockedEvents(input)
	return parseFundsLockedEntries(
		events.map((event) => ({
			topic: ["funds_locked", event.pid, event.aid] as unknown[],
			value: event.amount as unknown,
		})),
	)
}

interface RawEventEnvelope {
	topic: string[]
	value: { u128?: { hi: string; lo: string } }
	ledger: number
}

function decodeU128(raw: { hi: string; lo: string }): bigint {
	return (BigInt(raw.hi) << 64n) | BigInt(raw.lo)
}

/**
 * Live reader over Soroban-RPC `getEvents`, querying contract events for
 * `contractId` from `fromLedger`. Uses stellar-sdk only (no new port methods).
 */
export function createSorobanEventsReader(rpcUrl: string): ContractEventsReader {
	return {
		async getFundsLockedEvents({ contractId, fromLedger, limit }) {
			const response = await fetch(rpcUrl, {
				body: JSON.stringify({
					id: 1,
					jsonrpc: "2.0",
					method: "getEvents",
					params: {
						filters: [{ contractIds: [contractId], type: "contract" }],
						pagination: { limit },
						startLedger: fromLedger,
					},
				}),
				headers: { "Content-Type": "application/json" },
				method: "POST",
			})
			if (!response.ok) throw new Error(`Soroban getEvents failed: HTTP ${response.status}`)
			const payload = (await response.json()) as {
				result?: { events?: Array<{ ledger: number; topic: string[]; value: unknown }> }
				error?: { message?: string }
			}
			if (payload.error) throw new Error(`Soroban getEvents failed: ${payload.error.message ?? "unknown"}`)
			const out: Array<{ ledger: number; pid: number; aid: number; amount: bigint }> = []
			for (const event of payload.result?.events ?? []) {
				const parsed = parseContractEventTopic(event.topic, event.value)
				if (!parsed) continue
				out.push({ amount: parsed.amount, aid: parsed.aid, ledger: event.ledger, pid: parsed.pid })
			}
			return out
		},
	}
}

function parseContractEventTopic(
	topic: string[],
	value: unknown,
): { pid: number; aid: number; amount: bigint } | null {
	if (topic.length < 3 || topic[0] !== "funds_locked") return null
	let pid: number
	let aid: number
	try {
		const pidVal = scValToNative(xdr.ScVal.fromXDR(topic[1] ?? "", "base64"))
		const aidVal = scValToNative(xdr.ScVal.fromXDR(topic[2] ?? "", "base64"))
		pid = Number(pidVal)
		aid = Number(aidVal)
	} catch {
		return null
	}
	if (!Number.isSafeInteger(pid) || !Number.isSafeInteger(aid)) return null
	const envelope = value as RawEventEnvelope | null
	const u128 = envelope && typeof envelope === "object" ? envelope.value?.u128 : undefined
	if (!u128) return null
	const amount = decodeU128(u128)
	if (amount <= 0n) return null
	return { aid, amount, pid }
}

export function __testOnlyParseTopic(
	topic: string[],
	value: unknown,
): { pid: number; aid: number; amount: bigint } | null {
	return parseContractEventTopic(topic, value)
}
