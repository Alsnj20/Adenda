import {
	Account,
	BASE_FEE,
	Contract,
	Networks,
	TransactionBuilder,
	nativeToScVal,
	scValToNative,
	xdr,
} from "../../app-lib/sdk"
import type {
	OnChainDashboardSnapshot,
	OnChainNodeSnapshot,
	OnChainProjectSnapshot,
	OnChainSnapshot,
} from "./types"

const SIM_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF"
const DEFAULT_RPC_URL = "https://soroban-testnet.stellar.org"

function bytesToHex(val: unknown): string | undefined {
	if (typeof val === "string" && val.length > 0) return val.toLowerCase()
	if (val instanceof Uint8Array && val.length > 0) {
		return Array.from(val, (b) => b.toString(16).padStart(2, "0")).join("")
	}
	return undefined
}

function decodeEnum(val: unknown): string | undefined {
	if (typeof val === "string") return val
	if (Array.isArray(val) && typeof val[0] === "string") return val[0]
	return undefined
}

function toStr(val: unknown): string | undefined {
	if (typeof val === "bigint") return val.toString()
	if (typeof val === "number" && Number.isFinite(val)) return String(val)
	if (typeof val === "string") return val
	return undefined
}

async function simulateCall(
	rpcUrl: string,
	contractId: string,
	method: string,
	pid: number,
): Promise<unknown | null> {
	const contract = new Contract(contractId)
	const passphrase = process.env.PUBLIC_STELLAR_NETWORK_PASSPHRASE || Networks.TESTNET
	const tx = new TransactionBuilder(new Account(SIM_ACCOUNT, "0"), {
		fee: BASE_FEE,
		networkPassphrase: passphrase,
	})
		.addOperation(contract.call(method, nativeToScVal(BigInt(pid), { type: "u64" })))
		.setTimeout(30)
		.build()

	const res = await fetch(rpcUrl, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		signal: AbortSignal.timeout(4000),
		body: JSON.stringify({
			jsonrpc: "2.0",
			id: 1,
			method: "simulateTransaction",
			params: { transaction: tx.toXDR() },
		}),
	})
	if (!res.ok) return null
	const json = (await res.json()) as {
		result?: { error?: string; results?: Array<{ xdr?: string }> }
	}
	const retXdr = json.result?.results?.[0]?.xdr
	if (!retXdr || json.result?.error) return null
	return scValToNative(xdr.ScVal.fromXDR(retXdr, "base64"))
}

function mapProject(raw: Record<string, unknown>): OnChainProjectSnapshot {
	return {
		id: toStr(raw.id),
		admin: typeof raw.admin === "string" ? raw.admin : undefined,
		funder: typeof raw.funder === "string" ? raw.funder : undefined,
		arbiter: typeof raw.arbiter === "string" ? raw.arbiter : null,
		version: toStr(raw.version),
		node_count: toStr(raw.node_count),
		amendment_count: toStr(raw.amendment_count),
		cancelled: Boolean(raw.cancelled),
		meta_hash: bytesToHex(raw.meta_hash),
	}
}

function mapDashboard(raw: Record<string, unknown>): OnChainDashboardSnapshot {
	const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : []
	const nodes: OnChainNodeSnapshot[] = rawNodes.map((n) => {
		const item = n as Record<string, unknown>
		return {
			id: toStr(item.id) ?? "0",
			payee: typeof item.payee === "string" ? item.payee : undefined,
			amount: toStr(item.amount),
			funded_amount: toStr(item.funded_amount),
			deadline: toStr(item.deadline),
			status: decodeEnum(item.status),
			blocked: Boolean(item.blocked),
		}
	})
	return {
		project_id: toStr(raw.project_id),
		version: toStr(raw.version),
		budget: toStr(raw.budget),
		funded: toStr(raw.funded),
		coverage_bps: typeof raw.coverage_bps === "number" ? raw.coverage_bps : Number(raw.coverage_bps ?? 0),
		at_risk: typeof raw.at_risk === "number" ? raw.at_risk : Number(raw.at_risk ?? 0),
		vault_balance: toStr(raw.vault_balance),
		unallocated_vault: toStr(raw.unallocated_vault),
		nodes,
	}
}

export async function fetchOnChainSnapshot(
	pid: number,
	contractIdOverride?: string,
): Promise<OnChainSnapshot | null> {
	const contractId = contractIdOverride || process.env.PUBLIC_ADENDA_CONTRACT_ID || ""
	if (!contractId) return null
	const rpcUrl = process.env.PUBLIC_STELLAR_RPC_URL || DEFAULT_RPC_URL
	try {
		const [projRaw, dashRaw] = await Promise.all([
			simulateCall(rpcUrl, contractId, "get_project", pid),
			simulateCall(rpcUrl, contractId, "get_dashboard", pid),
		])
		if (!projRaw && !dashRaw) return null
		return {
			verified: true,
			contractId,
			rpcUrl,
			project: projRaw && typeof projRaw === "object" ? mapProject(projRaw as Record<string, unknown>) : undefined,
			dashboard: dashRaw && typeof dashRaw === "object" ? mapDashboard(dashRaw as Record<string, unknown>) : undefined,
		}
	} catch {
		return null
	}
}
