export type Role = "business" | "client" | "provider" | "arbiter" | "operator"
export type RoomStatus = "draft" | "active" | "completed" | "cancelled"

export interface RoomSummary {
	project_id: string
	name: string
	status: RoomStatus
	role?: Role
	chain_project_id?: string | null
}

export interface Account {
	userId: string
	email: string
	displayName: string
	status: string
}

export interface ScopeNode {
	title: string
	description: string
	payee: string
	amount: string
	deadline: string
	dependencies: string[]
}

export interface Scope {
	description: string
	payoutMode: "ByDeliverable" | "AllOrNothing"
	admin: string
	funder: string
	arbiter?: string
	deliverables: ScopeNode[]
}

export interface Room {
	projectId: string
	name: string
	status: RoomStatus
	role: Role
	chainProjectId: string | null
	contractId: string | null
	wallets: string[]
	members: { userId: string; email: string; role: Role; wallets: string[] }[]
	scope: {
		revision: number
		hash: string
		accepted: boolean
		scope: Scope
	} | null
	deliverables: {
		id: string
		title: string
		status: string
		description?: string
		amount?: string
		deadline?: string
		payee?: string
		fundedAmount?: string
		reviewDeadline?: string
		disputes?: { action: string; note: string; evidenceUri?: string }[]
	}[]
	pendingAmendment?: {
		id: string
		requiredSigners: string[]
		signatures?: string[]
		requiredFunding?: string
		fundedAmount?: string
	}
}

export interface Deposit {
	eventId: string
	receiptId: string
	txHash: string
	ledger: string
	sender: string
	amountStroops: string
	amendmentId: string
	status: string
}

export interface BellState {
	deposits: Deposit[]
	canClose: boolean
	canOperate: boolean
	inSync: boolean
}

export async function roomApi<T>(
	path: string,
	body?: unknown,
	method?: string,
): Promise<T> {
	const response = await fetch(path, {
		method: method ?? (body === undefined ? "GET" : "POST"),
		credentials: "same-origin",
		headers:
			body === undefined ? undefined : { "Content-Type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	})
	if (!response.ok) {
		const payload = (await response.json().catch(() => null)) as {
			message?: string
			error?: string
		} | null
		throw new Error(
			payload?.message ||
				payload?.error ||
				`Error de Adenda (HTTP ${response.status}).`,
		)
	}
	if (response.status === 204) return undefined as T
	return response.json() as Promise<T>
}
