import { type ProyectoListado } from "./useProyectos"

export const ESTADOS = {
	activo: "En curso",
	revision: "Adenda pendiente",
	riesgo: "En riesgo",
	pagado: "Pagado",
	cancelado: "Cancelado",
} as const

export type EstadoProyecto = keyof typeof ESTADOS

export function estadoProyecto(item: ProyectoListado): EstadoProyecto {
	const nodos = item.tablero.nodes.filter((nodo) => nodo.status !== "Cancelled")
	if (item.proyecto.cancelled || (!nodos.length && item.tablero.nodes.length)) {
		return "cancelado"
	}
	if (nodos.length && nodos.every((nodo) => nodo.status === "Released")) {
		return "pagado"
	}
	if (item.adenda) return "revision"
	if (item.tablero.at_risk > 0) return "riesgo"
	return "activo"
}

export function proximoVencimiento(item: ProyectoListado, ahora: bigint) {
	if (estadoProyecto(item) === "cancelado") return undefined
	return item.tablero.nodes.reduce<
		(typeof item.tablero.nodes)[number] | undefined
	>((proximo, nodo) => {
		if (
			nodo.deadline < ahora ||
			["Approved", "Released", "Cancelled"].includes(nodo.status)
		)
			return proximo
		return !proximo || nodo.deadline < proximo.deadline ? nodo : proximo
	}, undefined)
}

export function resumenProyectos(proyectos: ProyectoListado[], ahora: bigint) {
	let presupuesto = 0n
	let asegurado = 0n
	let vencimiento: { id: bigint; fecha: bigint } | undefined
	for (const item of proyectos) {
		if (estadoProyecto(item) === "cancelado") continue
		presupuesto += item.tablero.budget
		asegurado += item.tablero.funded
		const nodo = proximoVencimiento(item, ahora)
		if (nodo && (!vencimiento || nodo.deadline < vencimiento.fecha)) {
			vencimiento = { id: item.id, fecha: nodo.deadline }
		}
	}
	const bps = presupuesto > 0n ? (asegurado * 10_000n) / presupuesto : 0n
	return {
		presupuesto,
		asegurado,
		vencimiento,
		cobertura: Number(bps > 10_000n ? 10_000n : bps),
	}
}

export const rutaProyecto = (id: bigint) => `/p/${id}`
export const rutaAdenda = (id: bigint, adenda: bigint) =>
	`${rutaProyecto(id)}/a/${adenda}`

export function fechaBreve(fecha: bigint) {
	const milisegundos = Number(fecha) * 1000
	if (!Number.isFinite(milisegundos) || Math.abs(milisegundos) > 8.64e15)
		return "Sin fecha"
	return new Intl.DateTimeFormat("es-PE", {
		day: "numeric",
		month: "short",
		year: "numeric",
		timeZone: "UTC",
	}).format(milisegundos)
}
