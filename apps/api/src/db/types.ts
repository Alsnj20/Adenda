export type DisputeAction = "deliver" | "dispute" | "resolve"
export type BellDepositStatus =
	| "detected"
	| "claimed"
	| "failed"
	| "review"
	| "refunded"

export interface ProjectMeta {
	pid: number
	name: string
	client: string
	description: string
	metaHash: string
	createdAt: string
	updatedAt: string
}

export interface NodeMeta {
	pid: number
	nid: number
	title: string
	description: string
	evidenceURIs: string[]
	metaHash: string
}

export interface AmendmentMeta {
	pid: number
	aid: number
	title: string
	rationale: string
	metaHash: string
	createdAt: string
}

export interface DisputeLog {
	id: number
	pid: number
	nid: number
	actor: string
	action: DisputeAction
	note: string
	evidenceUri: string
	evidenceHash: string
	createdAt: string
}

export interface BellDeposit {
	txHash: string
	ledger: number
	pid: number
	aid: number
	muxId: string
	sender: string
	amountStroops: string
	status: BellDepositStatus
	detectedAt: string
	claimedAt: string | null
}

export interface ProjectBundle {
	version: 1
	project: ProjectMeta | null
	nodes: NodeMeta[]
	amendments: AmendmentMeta[]
	disputes: DisputeLog[]
}

export interface OnChainNodeSnapshot {
	id: number | string
	payee?: string
	amount?: number | string
	funded_amount?: number | string
	deadline?: number | string
	dependencies?: string[]
	delivered_at?: string
	review_deadline?: string
	status?: string
	blocked?: boolean
}

export interface OnChainDashboardSnapshot {
	project_id?: number | string
	version?: number | string
	budget?: number | string
	funded?: number | string
	coverage_bps?: number
	at_risk?: number
	vault_balance?: number | string
	project_allocated?: string
	unallocated_vault?: number | string
	nodes?: OnChainNodeSnapshot[]
}

export interface OnChainProjectSnapshot {
	id?: number | string
	admin?: string
	funder?: string
	arbiter?: string | null
	version?: number | string
	node_count?: number | string
	amendment_count?: number | string
	pending_amendment_id?: string
	cancelled?: boolean
	meta_hash?: string
	payout_mode?: string
	completed?: boolean
}

export interface OnChainAmendmentSnapshot {
	id: number | string
	required_funding?: number | string
	funded_so_far?: number | string
	executed?: boolean
	signatures?: string[]
	required_signers?: string[]
}

export interface OnChainSnapshot {
	verified: boolean
	contractId: string
	rpcUrl: string
	project?: OnChainProjectSnapshot
	dashboard?: OnChainDashboardSnapshot
}

export interface FinancialSummaryInput {
	version?: number
	budgetUsdc?: number
	fundedUsdc?: number
	coveragePct?: number
	vaultBalanceUsdc?: number
	muxedW?: string
	contractId?: string
	network?: string
}

export interface PdfReportInput {
	pid: number
	bundle: ProjectBundle
	financial?: FinancialSummaryInput
	onChain?: OnChainSnapshot | null
	dashboard?: OnChainDashboardSnapshot
	projectSnapshot?: OnChainProjectSnapshot
	amendmentSnapshots?: OnChainAmendmentSnapshot[]
	muxedW?: string
	contractId?: string
	network?: string
	generatedAt?: string
}
