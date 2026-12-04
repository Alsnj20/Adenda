import { type NodeStatus, type NodeView } from "../../../lib/adenda-client"
import { formatUsdc, shortAddr } from "../../../lib/adenda-format"
import { type Role, type Room } from "../room-api"

function simboloActivoPago(): string {
	const env =
		(import.meta as ImportMeta & { env?: Record<string, string | undefined> })
			.env ?? {}
	return env.PUBLIC_PAYMENT_ASSET_SYMBOL?.trim() || "USDC"
}

export const ROLES_SALA: Record<Role, string> = {
	business: "Empresa",
	client: "Cliente",
	provider: "Proveedor",
	arbiter: "Árbitro",
	operator: "Operador de plataforma",
}

export const ESTADOS_SALA: Record<string, string> = {
	draft: "Borrador",
	active: "Activo",
	funded: "Fondeado",
	delivered: "Entregado (7d)",
	disputed: "En disputa",
	approved: "Aprobado",
	released: "Pagado",
	completed: "Cerrado",
	cancelled: "Cancelado",
}

export const ESTADOS_DEPOSITO: Record<string, string> = {
	detected: "Detectado",
	pending: "Pendiente",
	ready: "Listo para acreditar",
	review: "En revisión",
	claimed: "Acreditado",
	refunded: "Devuelto",
}

export function normalizarEstadoNodo(status?: string): NodeStatus {
	const key = (status ?? "").toLowerCase()
	switch (key) {
		case "funded":
			return "Funded"
		case "delivered":
			return "Delivered"
		case "disputed":
			return "Disputed"
		case "approved":
			return "Approved"
		case "released":
			return "Released"
		case "cancelled":
			return "Cancelled"
		default:
			return "Draft"
	}
}

export function etiquetaEstadoSala(status?: string): string {
	if (!status) return "Pendiente"
	return ESTADOS_SALA[status.toLowerCase()] ?? status
}

export function claseInsigniaEstado(status?: string): string {
	switch ((status ?? "").toLowerCase()) {
		case "approved":
		case "released":
		case "completed":
		case "claimed":
		case "active":
			return "bg-exito-fondo text-exito-texto"
		case "funded":
		case "delivered":
		case "pending":
		case "detected":
		case "ready":
		case "review":
			return "bg-revision-fondo text-revision-texto"
		case "disputed":
		case "refunded":
			return "bg-riesgo-fondo text-riesgo-texto"
		case "cancelled":
			return "bg-fondo text-texto-secundario"
		default:
			return "bg-info-fondo text-info-texto"
	}
}

export function formatoMontoAsset(
	amount: bigint,
	compact = false,
	assetSymbol = simboloActivoPago(),
): string {
	return `${formatUsdc(amount, { compact }).replace("$", "")} ${assetSymbol}`
}

export function etiquetaAccionEvidencia(action: string): string {
	switch (action) {
		case "deliver":
			return "Entrega enviada"
		case "dispute":
			return "Disputa abierta"
		case "resolve":
			return "Resolución de árbitro"
		default:
			return action
	}
}

export function describirWalletSala(
	room: Room,
	address?: string | null,
): string {
	if (!address) return "Sin asignar"
	const member = room.members.find((m) => m.wallets.includes(address))
	if (member) {
		return `${member.email} (${ROLES_SALA[member.role] ?? member.role})`
	}
	if (room.scope?.scope.admin === address) return `Empresa · ${shortAddr(address)}`
	if (room.scope?.scope.funder === address) return `Cliente · ${shortAddr(address)}`
	if (room.scope?.scope.arbiter === address) return `Árbitro · ${shortAddr(address)}`
	return shortAddr(address)
}

export function tiempoRevisionRestante(
	reviewDeadline?: string,
	ahoraSeg = Math.floor(Date.now() / 1000),
): string | null {
	if (!reviewDeadline) return null
	const target = Number(reviewDeadline)
	if (!Number.isFinite(target) || target <= 0) return null
	const diff = target - ahoraSeg
	if (diff <= 0) {
		return "Ventana de 7 días vencida · lista para finalizar"
	}
	const dias = Math.floor(diff / 86400)
	const horas = Math.floor((diff % 86400) / 3600)
	if (dias > 0) return `Revisión automática en ${dias}d ${horas}h`
	const minutos = Math.max(1, Math.floor((diff % 3600) / 60))
	return `Revisión automática en ${horas}h ${minutos}m`
}

export function construirNodosGrafoSala(room: Room): {
	nodes: NodeView[]
	titles: Record<string, string>
	desdeAlcance: boolean
} {
	const titles: Record<string, string> = {}

	if (room.deliverables.length > 0) {
		const scopeByIndex = room.scope?.scope.deliverables ?? []
		const nodes: NodeView[] = room.deliverables.map((item, idx) => {
			const idNum = /^\d+$/.test(item.id) ? BigInt(item.id) : BigInt(idx + 1)
			const scopeMatch = scopeByIndex[idx]
			const depsRaw = item.dependencies ?? scopeMatch?.dependencies ?? []
			titles[idNum.toString()] = item.title
			return {
				id: idNum,
				payee: item.payee ?? scopeMatch?.payee ?? "",
				amount: BigInt(item.amount ?? scopeMatch?.amount ?? "0"),
				funded_amount: BigInt(item.fundedAmount ?? "0"),
				deadline: BigInt(item.deadline ?? scopeMatch?.deadline ?? "0"),
				dependencies: depsRaw
					.filter((dep) => /^\d+$/.test(dep))
					.map((dep) => Number(dep)),
				status: normalizarEstadoNodo(item.status),
				blocked: Boolean(item.blocked),
				delivered_at: item.deliveredAt ? BigInt(item.deliveredAt) : undefined,
				review_deadline: item.reviewDeadline
					? BigInt(item.reviewDeadline)
					: undefined,
			}
		})
		return { nodes, titles, desdeAlcance: false }
	}

	const scopeNodes = room.scope?.scope.deliverables ?? []
	const nodes: NodeView[] = scopeNodes.map((item, idx) => {
		const idNum = BigInt(idx + 1)
		titles[idNum.toString()] = item.title || `Entregable #${idx + 1}`
		return {
			id: idNum,
			payee: item.payee,
			amount: BigInt(item.amount || "0"),
			funded_amount: 0n,
			deadline: BigInt(item.deadline || "0"),
			dependencies: item.dependencies
				.filter((dep) => /^\d+$/.test(dep))
				.map((dep) => Number(dep)),
			status: "Draft",
			blocked: item.dependencies.length > 0,
		}
	})
	return { nodes, titles, desdeAlcance: true }
}

export interface ResumenFinancieroSala {
	presupuesto: bigint
	asegurado: bigint
	pagado: bigint
	porFondear: bigint
	coberturaPct: number
	enRevision: number
	aprobadosPorPagar: number
	completados: number
	totalEntregables: number
}

export function calcularResumenProyectoSala(
	room: Room,
): ResumenFinancieroSala {
	const presupuestoEntregables = room.deliverables.reduce(
		(acc, item) => acc + BigInt(item.amount ?? "0"),
		0n,
	)
	const presupuestoAlcance = (room.scope?.scope.deliverables ?? []).reduce(
		(acc, item) => acc + BigInt(item.amount || "0"),
		0n,
	)
	const presupuesto =
		room.dashboard?.budget != null
			? BigInt(room.dashboard.budget)
			: presupuestoEntregables > 0n
				? presupuestoEntregables
				: presupuestoAlcance

	const aseguradoEntregables = room.deliverables.reduce(
		(acc, item) => acc + BigInt(item.fundedAmount ?? "0"),
		0n,
	)
	const asegurado =
		room.dashboard?.funded != null
			? BigInt(room.dashboard.funded)
			: aseguradoEntregables

	const pagado = room.deliverables.reduce(
		(acc, item) =>
			item.amount && item.status.toLowerCase() === "released"
				? acc + BigInt(item.amount)
				: acc,
		0n,
	)

	const porFondearAdenda = room.pendingAmendment?.requiredFunding
		? BigInt(room.pendingAmendment.requiredFunding) -
			BigInt(room.pendingAmendment.fundedAmount ?? "0")
		: 0n
	const faltanteBase = presupuesto > asegurado ? presupuesto - asegurado : 0n
	const porFondear =
		porFondearAdenda > 0n ? porFondearAdenda : faltanteBase

	const coberturaPct =
		room.dashboard?.coverage_bps != null
			? Math.min(100, Math.round(room.dashboard.coverage_bps / 100))
			: presupuesto > 0n
				? Math.min(100, Number((asegurado * 100n) / presupuesto))
				: 0

	const enRevision = room.deliverables.filter((item) =>
		["delivered", "disputed"].includes(item.status.toLowerCase()),
	).length
	const aprobadosPorPagar = room.deliverables.filter(
		(item) => item.status.toLowerCase() === "approved",
	).length
	const completados = room.deliverables.filter((item) =>
		["approved", "released"].includes(item.status.toLowerCase()),
	).length
	const totalEntregables =
		room.deliverables.length > 0
			? room.deliverables.length
			: (room.scope?.scope.deliverables.length ?? 0)

	return {
		presupuesto,
		asegurado,
		pagado,
		porFondear,
		coberturaPct,
		enRevision,
		aprobadosPorPagar,
		completados,
		totalEntregables,
	}
}
