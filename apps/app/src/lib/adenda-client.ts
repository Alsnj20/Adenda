import {
	Account,
	Address,
	BASE_FEE,
	Contract,
	TransactionBuilder,
	nativeToScVal,
	rpc,
	scValToNative,
	xdr,
} from "@stellar-scaffold/app-lib/sdk"
import { parseAdendaError } from "@adenda/contracts/errors"
import {
	authorizeSorobanEntriesWithSecrets,
	signXdrWithAdditionalSecrets,
} from "./testnet-signer"

export type NodeStatus =
	| "Draft"
	| "Funded"
	| "Delivered"
	| "Disputed"
	| "Approved"
	| "Released"
	| "Cancelled"

export type PayoutMode = "ByDeliverable" | "AllOrNothing"

export interface ContractConfig {
	platform_admin: string
	bell_operator: string
	usdc: string
	treasury: string
	fee_bps: number
}

export interface Project {
	id: bigint
	admin: string
	funder: string
	arbiter: string | null
	token?: string
	payout_mode?: PayoutMode
	version: bigint
	node_count: bigint
	amendment_count: bigint
	pending_amendment_id?: bigint | null
	meta_hash?: string | null
	cancelled?: boolean
	completed?: boolean
	usdc?: string
}

export interface ProjectVersion {
	version: bigint
	budget: bigint
	max_deadline: bigint
	ledger: number
}

export interface Node {
	id: bigint
	payee: string
	amount: bigint
	funded_amount: bigint
	deadline: bigint
	dependencies: number[]
	status: NodeStatus
	delivered_at: bigint
	meta_hash: string | null
	evidence_hash: string | null
}

export interface NodeView {
	id: bigint
	payee: string
	amount: bigint
	funded_amount: bigint
	deadline: bigint
	dependencies: number[]
	status: NodeStatus
	blocked: boolean
	delivered_at?: bigint
	review_deadline?: bigint
	evidence_hash?: string | null
}

export interface ProjectDashboard {
	project_id: bigint
	version: bigint
	budget: bigint
	funded: bigint
	project_allocated?: bigint
	vault_balance?: bigint
	unallocated_vault?: bigint
	coverage_bps: number
	at_risk: number
	nodes: NodeView[]
}

export interface NodeChange {
	target?: bigint | null
	payee?: string | null
	amount?: bigint | null
	deadline?: bigint | null
	dependencies?: (bigint | number)[] | null
	meta_hash?: string | null
}

export interface Amendment {
	id: bigint
	project_id: bigint
	base_version?: bigint
	changes: NodeChange[]
	required_signers: string[]
	signatures: string[]
	required_funding: bigint
	funded_so_far: bigint
	meta_hash?: string | null
	executed: boolean
}

export interface AmendmentImpact {
	budget_before: bigint
	budget_after: bigint
	delta: bigint
	max_deadline_before: bigint
	max_deadline_after: bigint
	required_funding: bigint
	affected: bigint[]
}

export interface AdendaClientConfig {
	adendaContractId: string
	usdcContractId: string
	rpcUrl: string
	networkPassphrase: string
	allowHttp?: boolean
}

export interface TxSigner {
	publicKey: string
	signTransaction: (
		xdrStr: string,
		opts?: { networkPassphrase?: string; address?: string },
	) => Promise<{ signedTxXdr: string }>
}

const SIMULATION_SOURCE_ACCOUNT =
	"GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF"

let latestTxHash: string | null = null

export function getLastTxHash(): string | null {
	return latestTxHash
}

export function getAdendaConfig(): AdendaClientConfig {
	const env = (import.meta.env ?? {}) as Record<string, string | undefined>
	const rpcUrl =
		env.PUBLIC_STELLAR_RPC_URL || "https://soroban-testnet.stellar.org"
	return {
		adendaContractId: env.PUBLIC_ADENDA_CONTRACT_ID || "",
		usdcContractId: env.PUBLIC_USDC_CONTRACT_ID || "",
		rpcUrl,
		networkPassphrase:
			env.PUBLIC_STELLAR_NETWORK_PASSPHRASE ||
			"Test SDF Network ; September 2015",
		allowHttp: rpcUrl.startsWith("http://"),
	}
}

function createServer(cfg: AdendaClientConfig): rpc.Server {
	return new rpc.Server(cfg.rpcUrl, { allowHttp: Boolean(cfg.allowHttp) })
}

function requireContractId(id: string, name: string): string {
	if (!id) {
		throw new Error(`Missing ${name} environment variable`)
	}
	return id
}

function toBigInt(v: unknown, fallback = 0n): bigint {
	if (typeof v === "bigint") return v
	if (typeof v === "number") return BigInt(Math.trunc(v))
	if (typeof v === "string" && /^-?\d+$/.test(v)) return BigInt(v)
	return fallback
}

function bytesToHex(raw: unknown): string | null {
	if (raw == null) return null
	if (raw instanceof Uint8Array) {
		return Array.from(raw)
			.map((b) => b.toString(16).padStart(2, "0"))
			.join("")
	}
	if (typeof raw === "string" && raw.length > 0) {
		return raw
	}
	return null
}

function normalizeNodeStatus(raw: unknown): NodeStatus {
	const tag = Array.isArray(raw) ? raw[0] : raw
	switch (tag) {
		case "Draft":
		case "Funded":
		case "Delivered":
		case "Disputed":
		case "Approved":
		case "Released":
		case "Cancelled":
			return tag
		default:
			return "Draft"
	}
}

function normalizeNode(raw: Record<string, unknown>): Node {
	const dependencies = Array.isArray(raw.dependencies)
		? raw.dependencies.map((d) => Number(toBigInt(d)))
		: []
	return {
		id: toBigInt(raw.id),
		payee: String(raw.payee ?? ""),
		amount: toBigInt(raw.amount),
		funded_amount: toBigInt(raw.funded_amount),
		deadline: toBigInt(raw.deadline),
		dependencies,
		status: normalizeNodeStatus(raw.status),
		delivered_at: toBigInt(raw.delivered_at),
		meta_hash: bytesToHex(raw.meta_hash),
		evidence_hash: bytesToHex(raw.evidence_hash),
	}
}

function normalizeNodeView(raw: Record<string, unknown>): NodeView {
	const dependencies = Array.isArray(raw.dependencies)
		? raw.dependencies.map((d) => Number(toBigInt(d)))
		: []
	return {
		id: toBigInt(raw.id),
		payee: String(raw.payee ?? ""),
		amount: toBigInt(raw.amount),
		funded_amount: toBigInt(raw.funded_amount),
		deadline: toBigInt(raw.deadline),
		dependencies,
		status: normalizeNodeStatus(raw.status),
		blocked: Boolean(raw.blocked),
		...(raw.delivered_at != null
			? { delivered_at: toBigInt(raw.delivered_at) }
			: {}),
		...(raw.review_deadline != null
			? { review_deadline: toBigInt(raw.review_deadline) }
			: {}),
		evidence_hash: bytesToHex(raw.evidence_hash),
	}
}

function normalizePayoutMode(raw: unknown): PayoutMode {
	const tag = Array.isArray(raw) ? raw[0] : raw
	return tag === "AllOrNothing" ? "AllOrNothing" : "ByDeliverable"
}

function normalizeProject(raw: Record<string, unknown>): Project {
	return {
		id: toBigInt(raw.id),
		admin: String(raw.admin ?? ""),
		funder: String(raw.funder ?? ""),
		arbiter:
			raw.arbiter != null && String(raw.arbiter).length > 0
				? String(raw.arbiter)
				: null,
		...(raw.token ? { token: String(raw.token) } : {}),
		payout_mode: normalizePayoutMode(raw.payout_mode),
		version: toBigInt(raw.version),
		node_count: toBigInt(raw.node_count),
		amendment_count: toBigInt(raw.amendment_count),
		...(Object.hasOwn(raw, "pending_amendment_id")
			? {
					pending_amendment_id:
						raw.pending_amendment_id != null
							? toBigInt(raw.pending_amendment_id)
							: null,
				}
			: {}),
		meta_hash: bytesToHex(raw.meta_hash),
		cancelled: Boolean(raw.cancelled),
		completed: Boolean(raw.completed),
		...(raw.usdc ? { usdc: String(raw.usdc) } : {}),
	}
}

function normalizeProjectVersion(raw: Record<string, unknown>): ProjectVersion {
	return {
		version: toBigInt(raw.version),
		budget: toBigInt(raw.budget),
		max_deadline: toBigInt(raw.max_deadline),
		ledger: Number(raw.ledger ?? 0),
	}
}

function normalizeNodeChange(raw: Record<string, unknown>): NodeChange {
	return {
		target: raw.target != null ? toBigInt(raw.target) : null,
		payee: raw.payee != null ? String(raw.payee) : null,
		amount: raw.amount != null ? toBigInt(raw.amount) : null,
		deadline: raw.deadline != null ? toBigInt(raw.deadline) : null,
		dependencies: Array.isArray(raw.dependencies)
			? raw.dependencies.map((d) => toBigInt(d))
			: null,
		meta_hash: bytesToHex(raw.meta_hash),
	}
}

function normalizeAmendment(raw: Record<string, unknown>): Amendment {
	return {
		id: toBigInt(raw.id),
		project_id: toBigInt(raw.project_id),
		...(raw.base_version != null
			? { base_version: toBigInt(raw.base_version) }
			: {}),
		changes: Array.isArray(raw.changes)
			? raw.changes.map((c) =>
					normalizeNodeChange(c as Record<string, unknown>),
				)
			: [],
		required_signers: Array.isArray(raw.required_signers)
			? raw.required_signers.map(String)
			: [],
		signatures: Array.isArray(raw.signatures) ? raw.signatures.map(String) : [],
		required_funding: toBigInt(raw.required_funding),
		funded_so_far: toBigInt(raw.funded_so_far),
		meta_hash: bytesToHex(raw.meta_hash),
		executed: Boolean(raw.executed),
	}
}

function normalizeImpact(raw: Record<string, unknown>): AmendmentImpact {
	return {
		budget_before: toBigInt(raw.budget_before),
		budget_after: toBigInt(raw.budget_after),
		delta: toBigInt(raw.delta),
		max_deadline_before: toBigInt(raw.max_deadline_before),
		max_deadline_after: toBigInt(raw.max_deadline_after),
		required_funding: toBigInt(raw.required_funding),
		affected: Array.isArray(raw.affected)
			? raw.affected.map((id) => toBigInt(id))
			: [],
	}
}

function encodeU64(val: bigint | number): xdr.ScVal {
	return nativeToScVal(BigInt(val), { type: "u64" })
}

function encodeI128(val: bigint | number): xdr.ScVal {
	return nativeToScVal(BigInt(val), { type: "i128" })
}

function encodeBool(val: boolean): xdr.ScVal {
	return nativeToScVal(val, { type: "bool" })
}

function encodeAddress(addr: string): xdr.ScVal {
	return Address.fromString(addr).toScVal()
}

function encodeOptionAddress(addr?: string | null): xdr.ScVal {
	if (!addr) return xdr.ScVal.scvVoid()
	return encodeAddress(addr)
}

function encodePayoutMode(mode: PayoutMode = "ByDeliverable"): xdr.ScVal {
	return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(mode)])
}

function encodeU64Vec(ids: readonly (bigint | number)[]): xdr.ScVal {
	return xdr.ScVal.scvVec(ids.map((id) => encodeU64(id)))
}

function encodeVoid(): xdr.ScVal {
	return xdr.ScVal.scvVoid()
}

export function bytes32ToScVal(hex: string): xdr.ScVal {
	if (!hex || !hex.trim()) {
		throw new Error("Missing 32-byte hex hash: expected 64 hex chars")
	}
	return optBytes32ToScVal(hex)
}

export function optBytes32ToScVal(hex?: string | null): xdr.ScVal {
	if (!hex) return xdr.ScVal.scvVoid()
	const cleaned = hex.trim().replace(/^0x/i, "")
	if (!/^[0-9a-fA-F]{64}$/.test(cleaned)) {
		throw new Error("Invalid 32-byte hex hash: expected 64 hex chars")
	}
	const bytes = new Uint8Array(32)
	for (let i = 0; i < 32; i++) {
		bytes[i] = Number.parseInt(cleaned.slice(i * 2, i * 2 + 2), 16)
	}
	return nativeToScVal(bytes, { type: "bytes" })
}

function encodeNodeChange(change: NodeChange): xdr.ScVal {
	const entries: xdr.ScMapEntry[] = [
		new xdr.ScMapEntry({
			key: nativeToScVal("amount", { type: "symbol" }),
			val: change.amount != null ? encodeI128(change.amount) : encodeVoid(),
		}),
		new xdr.ScMapEntry({
			key: nativeToScVal("deadline", { type: "symbol" }),
			val: change.deadline != null ? encodeU64(change.deadline) : encodeVoid(),
		}),
		new xdr.ScMapEntry({
			key: nativeToScVal("dependencies", { type: "symbol" }),
			val:
				change.dependencies != null
					? encodeU64Vec(change.dependencies)
					: encodeVoid(),
		}),
		new xdr.ScMapEntry({
			key: nativeToScVal("meta_hash", { type: "symbol" }),
			val: optBytes32ToScVal(change.meta_hash),
		}),
		new xdr.ScMapEntry({
			key: nativeToScVal("payee", { type: "symbol" }),
			val: change.payee != null ? encodeAddress(change.payee) : encodeVoid(),
		}),
		new xdr.ScMapEntry({
			key: nativeToScVal("target", { type: "symbol" }),
			val: change.target != null ? encodeU64(change.target) : encodeVoid(),
		}),
	]
	return xdr.ScVal.scvMap(entries)
}

function encodeNodeChanges(changes: readonly NodeChange[]): xdr.ScVal {
	return xdr.ScVal.scvVec(changes.map(encodeNodeChange))
}

async function simulateRead<T>(
	cfg: AdendaClientConfig,
	contractId: string,
	method: string,
	args: xdr.ScVal[],
): Promise<T> {
	const server = createServer(cfg)
	const contract = new Contract(contractId)
	const source = new Account(SIMULATION_SOURCE_ACCOUNT, "0")
	const tx = new TransactionBuilder(source, {
		fee: BASE_FEE,
		networkPassphrase: cfg.networkPassphrase,
	})
		.addOperation(contract.call(method, ...args))
		.setTimeout(30)
		.build()

	const sim = await server.simulateTransaction(tx)
	if (rpc.Api.isSimulationError(sim)) {
		const parsed = parseAdendaError(sim.error)
		const error = new Error(parsed.message) as Error & {
			code?: number | null
			raw?: string
		}
		error.code = parsed.code
		error.raw = sim.error
		throw error
	}

	if (!sim.result) {
		throw new Error(`Simulation returned no result for ${method}`)
	}

	return scValToNative(sim.result.retval) as T
}

async function invokeWrite<T>(
	cfg: AdendaClientConfig,
	signer: TxSigner,
	contractId: string,
	method: string,
	args: xdr.ScVal[],
	extraSignerSecrets?: readonly string[],
): Promise<{ result: T; txHash: string }> {
	const server = createServer(cfg)
	const contract = new Contract(contractId)
	const sourceAccount = await server.getAccount(signer.publicKey)

	const baseOp = contract.call(method, ...args)
	const tx = new TransactionBuilder(sourceAccount, {
		fee: BASE_FEE,
		networkPassphrase: cfg.networkPassphrase,
	})
		.addOperation(baseOp)
		.setTimeout(180)
		.build()

	let prepared
	try {
		if (extraSignerSecrets && extraSignerSecrets.length > 0) {
			const sim = await server.simulateTransaction(tx)
			if (rpc.Api.isSimulationError(sim)) {
				throw new Error(sim.error)
			}
			const rawAuth = sim.result?.auth ?? []
			if (rawAuth.length > 0 && sim.result) {
				const latestLedger = await server.getLatestLedger()
				sim.result.auth = await authorizeSorobanEntriesWithSecrets(
					rawAuth,
					extraSignerSecrets,
					latestLedger.sequence + 100,
					cfg.networkPassphrase,
				)
			}
			prepared = rpc.assembleTransaction(tx, sim).build()
		} else {
			prepared = await server.prepareTransaction(tx)
		}
	} catch (err) {
		const parsed = parseAdendaError(err)
		const error = new Error(parsed.message) as Error & {
			code?: number | null
			cause?: unknown
		}
		error.code = parsed.code
		error.cause = err
		throw error
	}

	let { signedTxXdr } = await signer.signTransaction(prepared.toXDR(), {
		networkPassphrase: cfg.networkPassphrase,
		address: signer.publicKey,
	})

	if (extraSignerSecrets && extraSignerSecrets.length > 0) {
		signedTxXdr = signXdrWithAdditionalSecrets(
			signedTxXdr,
			cfg.networkPassphrase,
			extraSignerSecrets,
		).signedTxXdr
	}

	const signedTx = TransactionBuilder.fromXDR(
		signedTxXdr,
		cfg.networkPassphrase,
	)
	const sendResp = await server.sendTransaction(signedTx)
	if (sendResp.status === "ERROR") {
		const parsed = parseAdendaError(sendResp.errorResult ?? sendResp)
		throw new Error(parsed.message)
	}

	const deadline = Date.now() + 30_000
	while (Date.now() < deadline) {
		const txResp = await server.getTransaction(sendResp.hash)
		if (txResp.status === rpc.Api.GetTransactionStatus.SUCCESS) {
			latestTxHash = sendResp.hash
			const result = txResp.returnValue
				? (scValToNative(txResp.returnValue) as T)
				: (undefined as T)
			return { result, txHash: sendResp.hash }
		}
		if (txResp.status === rpc.Api.GetTransactionStatus.FAILED) {
			const parsed = parseAdendaError(txResp.resultXdr ?? txResp)
			throw new Error(parsed.message)
		}
		await new Promise((r) => setTimeout(r, 1500))
	}

	throw new Error(
		`Transacción enviada (${sendResp.hash}) pero agotó el tiempo de confirmación.`,
	)
}

export interface BellClaim {
	method?:
		| "credit_bell_deposit_receipt"
		| "claim_node_deposit_receipt"
		| "claim_amendment_deposit_receipt"
	projectId: string
	amendmentId: string
	receiptId: string
	amountStroops: string
	allocations: { nodeId: string; amountStroops: string }[]
}

export function claimBellReceipt(
	signer: TxSigner,
	contractId: string,
	claim: BellClaim,
) {
	const amendmentId = BigInt(claim.amendmentId || "0")
	const allocations =
		amendmentId === 0n
			? claim.allocations.map(({ nodeId, amountStroops }) =>
					xdr.ScVal.scvVec([
						encodeU64(BigInt(nodeId)),
						encodeI128(BigInt(amountStroops)),
					]),
				)
			: []
	return invokeWrite<boolean>(
		getAdendaConfig(),
		signer,
		contractId,
		"credit_bell_deposit_receipt",
		[
			encodeU64(BigInt(claim.projectId)),
			encodeU64(amendmentId),
			bytes32ToScVal(claim.receiptId),
			encodeI128(BigInt(claim.amountStroops)),
			xdr.ScVal.scvVec(allocations),
		],
	)
}

export function completeRoomProject(
	signer: TxSigner,
	contractId: string,
	projectId: string,
) {
	return invokeWrite(
		getAdendaConfig(),
		signer,
		contractId,
		"complete_project",
		[encodeU64(BigInt(projectId))],
	)
}

export function refundBellReceipt(
	signer: TxSigner,
	contractId: string,
	refund: {
		projectId: string
		receiptId: string
		sender: string
		amountStroops: string
	},
) {
	return invokeWrite(
		getAdendaConfig(),
		signer,
		contractId,
		"refund_bell_deposit_receipt",
		[
			encodeU64(BigInt(refund.projectId)),
			bytes32ToScVal(refund.receiptId),
			encodeAddress(refund.sender),
			encodeI128(BigInt(refund.amountStroops)),
		],
	)
}

export async function getConfig(
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<ContractConfig> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const raw = await simulateRead<Record<string, unknown>>(
		cfg,
		contractId,
		"get_contract_config",
		[],
	)
	const operator = String(raw.bell_operator ?? raw.platform_admin ?? "")
	return {
		platform_admin: operator,
		bell_operator: operator,
		usdc: String(raw.usdc ?? cfg.usdcContractId ?? ""),
		treasury: String(raw.treasury ?? ""),
		fee_bps: Number(raw.fee_bps ?? 0),
	}
}

export async function getProjectCount(
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<bigint> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const raw = await simulateRead<unknown>(
		cfg,
		contractId,
		"get_project_count",
		[],
	)
	return toBigInt(raw)
}

export async function getDashboard(
	pid: bigint | number,
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<ProjectDashboard> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const raw = await simulateRead<Record<string, unknown>>(
		cfg,
		contractId,
		"get_project_dashboard",
		[encodeU64(pid)],
	)
	return {
		project_id: toBigInt(raw.project_id),
		version: toBigInt(raw.version),
		budget: toBigInt(raw.budget),
		funded: toBigInt(raw.funded),
		...(raw.project_allocated != null
			? { project_allocated: toBigInt(raw.project_allocated) }
			: {}),
		...(raw.vault_balance != null
			? { vault_balance: toBigInt(raw.vault_balance) }
			: {}),
		...(raw.unallocated_vault != null
			? { unallocated_vault: toBigInt(raw.unallocated_vault) }
			: {}),
		coverage_bps: Number(raw.coverage_bps ?? 0),
		at_risk: Number(raw.at_risk ?? 0),
		nodes: Array.isArray(raw.nodes)
			? raw.nodes.map((n) => normalizeNodeView(n as Record<string, unknown>))
			: [],
	}
}

export async function getProject(
	pid: bigint | number,
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<Project> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const raw = await simulateRead<Record<string, unknown>>(
		cfg,
		contractId,
		"get_project_details",
		[encodeU64(pid)],
	)
	return normalizeProject(raw)
}

export async function getNode(
	projectId: bigint | number,
	nodeId: bigint | number,
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<Node> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const raw = await simulateRead<Record<string, unknown>>(
		cfg,
		contractId,
		"get_deliverable_details",
		[encodeU64(projectId), encodeU64(nodeId)],
	)
	return normalizeNode(raw)
}

export async function getVersion(
	projectId: bigint | number,
	version: bigint | number,
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<ProjectVersion> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const raw = await simulateRead<Record<string, unknown>>(
		cfg,
		contractId,
		"get_project_version",
		[encodeU64(projectId), encodeU64(version)],
	)
	return normalizeProjectVersion(raw)
}

export async function getProjectAllocated(
	projectId: bigint | number,
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<bigint> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const raw = await simulateRead<unknown>(
		cfg,
		contractId,
		"get_project_allocated_balance",
		[encodeU64(projectId)],
	)
	return toBigInt(raw)
}

export async function getAmendment(
	pid: bigint | number,
	aid: bigint | number,
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<Amendment> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const raw = await simulateRead<Record<string, unknown>>(
		cfg,
		contractId,
		"get_amendment_details",
		[encodeU64(pid), encodeU64(aid)],
	)
	return normalizeAmendment(raw)
}

export async function previewImpact(
	pid: bigint | number,
	changes: readonly NodeChange[],
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<AmendmentImpact> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const raw = await simulateRead<Record<string, unknown>>(
		cfg,
		contractId,
		"preview_amendment_impact",
		[encodeU64(pid), encodeNodeChanges(changes)],
	)
	return normalizeImpact(raw)
}

export async function fetchUsdcBalance(
	address: string,
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<bigint> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const usdcId = requireContractId(
		cfg.usdcContractId,
		"PUBLIC_USDC_CONTRACT_ID",
	)
	const raw = await simulateRead<unknown>(cfg, usdcId, "balance", [
		encodeAddress(address),
	])
	return toBigInt(raw)
}

export async function createProject(
	params: {
		admin: string
		funder: string
		arbiter?: string | null
		payoutMode?: PayoutMode
		metaHash?: string | null
		signTransaction: TxSigner["signTransaction"]
	},
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<{ projectId: bigint; txHash: string }> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const args = [
		encodeAddress(params.admin),
		encodeAddress(params.funder),
		encodeOptionAddress(params.arbiter),
		encodePayoutMode(params.payoutMode ?? "ByDeliverable"),
		optBytes32ToScVal(params.metaHash),
	]
	const { result, txHash } = await invokeWrite<unknown>(
		cfg,
		{ publicKey: params.admin, signTransaction: params.signTransaction },
		contractId,
		"create_project",
		args,
	)
	return { projectId: toBigInt(result), txHash }
}

export async function addNode(
	params: {
		projectId: bigint | number
		payee: string
		amount: bigint
		deadline: bigint | number
		dependencies: readonly (bigint | number)[]
		metaHash?: string | null
		admin: string
		signTransaction: TxSigner["signTransaction"]
	},
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<{ nodeId: bigint; txHash: string }> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const { result, txHash } = await invokeWrite<unknown>(
		cfg,
		{ publicKey: params.admin, signTransaction: params.signTransaction },
		contractId,
		"add_project_deliverable",
		[
			encodeU64(params.projectId),
			encodeAddress(params.payee),
			encodeI128(params.amount),
			encodeU64(params.deadline),
			encodeU64Vec(params.dependencies),
			optBytes32ToScVal(params.metaHash),
		],
	)
	return { nodeId: toBigInt(result), txHash }
}

/** @deprecated Replaced by `claimBellReceipt` (`credit_bell_deposit_receipt`). */
export async function claimNodeDeposit(
	_signer: TxSigner,
	_pid: bigint | number,
	_nid: bigint | number,
	_amount: bigint,
	_cfgOverride?: Partial<AdendaClientConfig>,
): Promise<{ status: NodeStatus; txHash: string }> {
	throw new Error(
		"Direct claim_node_deposit is removed; use claimBellReceipt (credit_bell_deposit_receipt) with a verified Bell deposit receipt.",
	)
}

export async function approveNode(
	params: {
		projectId: bigint | number
		nodeId: bigint | number
		approver: string
		signTransaction: TxSigner["signTransaction"]
	},
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<{ txHash: string }> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const { txHash } = await invokeWrite<void>(
		cfg,
		{ publicKey: params.approver, signTransaction: params.signTransaction },
		contractId,
		"approve_deliverable_work",
		[
			encodeU64(params.projectId),
			encodeU64(params.nodeId),
			encodeAddress(params.approver),
		],
	)
	return { txHash }
}

export async function createAmendment(
	params: {
		projectId: bigint | number
		changes: readonly NodeChange[]
		metaHash?: string | null
		admin: string
		signTransaction: TxSigner["signTransaction"]
	},
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<{ amendmentId: bigint; txHash: string }> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const { result, txHash } = await invokeWrite<unknown>(
		cfg,
		{ publicKey: params.admin, signTransaction: params.signTransaction },
		contractId,
		"propose_scope_amendment",
		[
			encodeU64(params.projectId),
			encodeNodeChanges(params.changes),
			optBytes32ToScVal(params.metaHash),
		],
	)
	return { amendmentId: toBigInt(result), txHash }
}

export async function signAmendment(
	signer: TxSigner,
	pid: bigint | number,
	aid: bigint | number,
	signerAddress: string = signer.publicKey,
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<{ executed: boolean; txHash: string }> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const { result, txHash } = await invokeWrite<boolean>(
		cfg,
		signer,
		contractId,
		"sign_scope_amendment",
		[encodeU64(pid), encodeU64(aid), encodeAddress(signerAddress)],
	)
	return { executed: Boolean(result), txHash }
}

/** @deprecated Replaced by `claimBellReceipt` (`credit_bell_deposit_receipt`). */
export async function claimPushDeposit(
	_signer: TxSigner,
	_pid: bigint | number,
	_aid: bigint | number,
	_amount: bigint,
	_cfgOverride?: Partial<AdendaClientConfig>,
): Promise<{ executed: boolean; txHash: string }> {
	throw new Error(
		"Direct claim_push_deposit is removed; use claimBellReceipt (credit_bell_deposit_receipt) with a verified Bell deposit receipt.",
	)
}

export async function cancelAmendment(
	params: {
		projectId: bigint | number
		amendmentId: bigint | number
		caller: string
		signTransaction: TxSigner["signTransaction"]
	},
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<bigint> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const { result } = await invokeWrite<unknown>(
		cfg,
		{ publicKey: params.caller, signTransaction: params.signTransaction },
		contractId,
		"cancel_scope_amendment",
		[
			encodeU64(params.projectId),
			encodeU64(params.amendmentId),
			encodeAddress(params.caller),
		],
	)
	return toBigInt(result)
}

export async function releaseBatch(
	params: {
		projectId: bigint | number
		nodeIds: readonly (bigint | number)[]
		sourceAddress: string
		signTransaction: TxSigner["signTransaction"]
	},
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<{ txHash: string }> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const { txHash } = await invokeWrite<void>(
		cfg,
		{
			publicKey: params.sourceAddress,
			signTransaction: params.signTransaction,
		},
		contractId,
		"release_approved_payments",
		[encodeU64(params.projectId), encodeU64Vec(params.nodeIds)],
	)
	return { txHash }
}

export async function cancelProject(
	params: {
		projectId: bigint | number
		byArbiter: boolean
		sourceAddress: string
		signTransaction: TxSigner["signTransaction"]
		extraSignerSecrets?: readonly string[]
	},
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<{ refunded: bigint; txHash: string }> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const { result, txHash } = await invokeWrite<unknown>(
		cfg,
		{
			publicKey: params.sourceAddress,
			signTransaction: params.signTransaction,
		},
		contractId,
		"cancel_project_and_settle",
		[encodeU64(params.projectId), encodeBool(params.byArbiter)],
		!params.byArbiter ? params.extraSignerSecrets : undefined,
	)
	return { refunded: toBigInt(result), txHash }
}

export async function submitDelivery(
	params: {
		projectId: bigint | number
		nodeId: bigint | number
		payee: string
		evidenceHash?: string | null
		signTransaction: TxSigner["signTransaction"]
	},
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<bigint> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const { result } = await invokeWrite<unknown>(
		cfg,
		{ publicKey: params.payee, signTransaction: params.signTransaction },
		contractId,
		"submit_deliverable_work",
		[
			encodeU64(params.projectId),
			encodeU64(params.nodeId),
			optBytes32ToScVal(params.evidenceHash),
		],
	)
	return toBigInt(result)
}

export async function finalizeDelivery(
	params: {
		projectId: bigint | number
		nodeId: bigint | number
		sourceAddress: string
		signTransaction: TxSigner["signTransaction"]
	},
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<void> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	await invokeWrite<void>(
		cfg,
		{
			publicKey: params.sourceAddress,
			signTransaction: params.signTransaction,
		},
		contractId,
		"finalize_deliverable_review",
		[encodeU64(params.projectId), encodeU64(params.nodeId)],
	)
}

export async function disputeNode(
	params: {
		projectId: bigint | number
		nodeId: bigint | number
		funder: string
		evidenceHash?: string | null
		signTransaction: TxSigner["signTransaction"]
	},
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<void> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	await invokeWrite<void>(
		cfg,
		{ publicKey: params.funder, signTransaction: params.signTransaction },
		contractId,
		"open_deliverable_dispute",
		[
			encodeU64(params.projectId),
			encodeU64(params.nodeId),
			optBytes32ToScVal(params.evidenceHash),
		],
	)
}

export async function resolveDispute(
	params: {
		projectId: bigint | number
		nodeId: bigint | number
		approve: boolean
		arbiter: string
		signTransaction: TxSigner["signTransaction"]
	},
	cfgOverride?: Partial<AdendaClientConfig>,
): Promise<NodeStatus> {
	const cfg = { ...getAdendaConfig(), ...cfgOverride }
	const contractId = requireContractId(
		cfg.adendaContractId,
		"PUBLIC_ADENDA_CONTRACT_ID",
	)
	const { result } = await invokeWrite<unknown>(
		cfg,
		{ publicKey: params.arbiter, signTransaction: params.signTransaction },
		contractId,
		"resolve_deliverable_dispute",
		[
			encodeU64(params.projectId),
			encodeU64(params.nodeId),
			encodeBool(params.approve),
		],
	)
	return normalizeNodeStatus(result)
}
