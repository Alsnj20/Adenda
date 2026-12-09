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
	joinCode?: string | null
	chainProjectId: string | null
	contractId: string | null
	wallets: string[]
	members: {
		userId: string
		email: string
		role: Role
		wallets: string[]
		invitedWallet?: string | null
	}[]
	pendingInvitations?: { email: string; role: Role; wallet: string | null }[]
	scope: {
		revision: number
		hash: string
		accepted: boolean
		scope: Scope
	} | null
	dashboard?: { budget?: string; funded?: string; coverage_bps: number }
	project?: {
		admin?: string
		funder?: string
		arbiter?: string | null
		payout_mode?: string
		status?: string
		pending_amendment_id?: string | null
	}
	deliverables: {
		id: string
		title: string
		status: string
		description?: string
		amount?: string
		deadline?: string
		payee?: string
		fundedAmount?: string
		dependencies?: string[]
		blocked?: boolean
		deliveredAt?: string
		reviewDeadline?: string
		disputes?: {
			actor?: string
			action: string
			note: string
			evidenceUri?: string
			createdAt?: string
		}[]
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

export interface JoinPreview {
	projectId: string
	name: string
	status: RoomStatus
	takenRoles: {
		client: boolean
		arbiter: boolean
	}
	members: { role: string }[]
}

export interface JoinAcceptResponse {
	projectId: string
	role: Role
}

export interface EventsSummary {
	version: string
}

const errorMessages: Record<string, string> = {
	"Business account approval required":
		"Necesitas que aprueben tu cuenta de empresa antes de crear proyectos.",
	"Active room membership required": "No tienes acceso a este proyecto.",
	"Business membership required":
		"Esta acción es exclusiva de la empresa del proyecto.",
	"Client membership required":
		"Esta acción es exclusiva del cliente del proyecto.",
	"Platform admin required":
		"Necesitas una cuenta administradora de la plataforma.",
	"Platform operator wallet required":
		"Necesitas una wallet de operador de la plataforma para usar Bell.",
	"Bell is not configured": "La conexión de Bell todavía no está configurada.",
	"Project name is required": "Escribe un nombre para el proyecto.",
	"Valid invited email and role are required":
		"Revisa el correo y el rol de la persona invitada.",
	"Email delivery failed. Try sending the invitation again.":
		"No se pudo enviar el correo. Inténtalo de nuevo.",
	"Invalid project scope": "Revisa los datos del alcance antes de guardarlo.",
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
			error?: string | { message?: string }
		} | null
		const message =
			payload?.message ||
			(typeof payload?.error === "string"
				? payload.error
				: payload?.error?.message)
		throw new Error(
			errorMessages[message ?? ""] ??
				message ??
				`No se pudo completar la solicitud (HTTP ${response.status}).`,
		)
	}
	if (response.status === 204) return undefined as T
	return response.json() as Promise<T>
}
