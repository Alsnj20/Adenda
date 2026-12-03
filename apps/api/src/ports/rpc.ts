import { rpc as StellarRpc, scValToNative } from "@stellar/stellar-sdk";

export type SacTransferEvent = {
	txHash: string;
	ledger: number;
	to: string;
	toMuxedId: bigint | null;
	from: string;
	amount: bigint;
};

export interface RpcPort {
	getSacTransferEvents(opts: {
		usdc: string;
		contractId: string;
		fromLedger: number;
		limit: number;
	}): Promise<SacTransferEvent[]>;
}

function toBigint(raw: unknown): bigint | null {
	if (typeof raw === "bigint") return raw;
	if (typeof raw === "number" && Number.isSafeInteger(raw) && raw >= 0) return BigInt(raw);
	if (typeof raw === "string" && /^\d+$/.test(raw)) {
		try {
			return BigInt(raw);
		} catch {
			return null;
		}
	}
	return null;
}

/** Live Stellar RPC implementation: queries SAC `transfer` events for a vault contract. */
export class StellarRpcPort implements RpcPort {
	private readonly server: InstanceType<typeof StellarRpc.Server>;

	constructor(private readonly url: string) {
		this.server = new StellarRpc.Server(url);
	}
	async getLatestLedger(): Promise<number> {
		const latest = await this.server.getLatestLedger();
		return latest.sequence;
	}

	async getSacTransferEvents(opts: {
		usdc: string;
		contractId: string;
		fromLedger: number;
		limit: number;
	}): Promise<SacTransferEvent[]> {
		// SAC transfer events are emitted BY the USDC contract: filter by it,
		// then match transfer/to/muxId client-side (topics filters with "*" do
		// not encode in this SDK version). Mirrors adenda-bell.ts watcher.
		const response = await this.server.getEvents({
			startLedger: opts.fromLedger,
			filters: [{ type: "contract", contractIds: [opts.usdc] }],
			limit: opts.limit,
		});
		const out: SacTransferEvent[] = [];
		for (const event of response.events ?? []) {
			try {
				const topics = (event.topic ?? []).map((t) => scValToNative(t));
				if (topics[0] !== "transfer") continue;
				const from = typeof topics[1] === "string" ? topics[1] : "";
				const to = typeof topics[2] === "string" ? topics[2] : "";
				if (to !== opts.contractId) continue;
				const data = scValToNative(event.value) as unknown;
				if (!data || typeof data !== "object") continue;
				const record = data as Record<string, unknown>;
				const toMuxedId =
					"to_muxed_id" in record ? (toBigint(record.to_muxed_id) ?? null) : null;
				const amount = toBigint(record.amount);
				if (amount === null || amount <= 0n) continue;
				out.push({ txHash: event.txHash, ledger: event.ledger, to, toMuxedId, from, amount });
			} catch {
				continue;
			}
		}
		return out;
	}
}

/** Deterministic fake: replays one scripted page per call and records every call. */
export class FakeRpcPort implements RpcPort {
	readonly calls: Array<{
		usdc: string;
		contractId: string;
		fromLedger: number;
		limit: number;
	}> = [];

	constructor(private readonly pages: SacTransferEvent[][] = []) {}

	async getSacTransferEvents(opts: {
		usdc: string;
		contractId: string;
		fromLedger: number;
		limit: number;
	}): Promise<SacTransferEvent[]> {
		this.calls.push({ ...opts });
		return this.pages.length > 0 ? (this.pages.shift() ?? []) : [];
	}
}
