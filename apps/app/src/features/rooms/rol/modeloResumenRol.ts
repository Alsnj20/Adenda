import type { Room } from "../room-api"
import type { RolEfectivo } from "./modeloRol"

export interface KpiRol {
	titulo: string
	valor: string | number
	detalle: string
}

export interface PendienteRol {
	clave: string
	proyectoId: string
	titulo: string
	accion: string
}

export interface ResumenRol {
	kpis: KpiRol[]
	pendientes: PendienteRol[]
}

type Entregable = Room["deliverables"][number]

const estado = (e: Entregable) => e.status?.toLowerCase() ?? ""

export const estaFondeado = (e: Entregable) =>
	BigInt(e.fundedAmount ?? "0") >= BigInt(e.amount ?? "0") &&
	BigInt(e.amount ?? "0") > 0n

function suma(valores: (string | undefined)[]) {
	return valores.reduce((t, v) => t + BigInt(v ?? "0"), 0n)
}

function misEntregables(sala: Room, wallets: string[]) {
	return sala.deliverables.filter((e) => e.payee && wallets.includes(e.payee))
}

function firmasPendientes(sala: Room, wallets: string[]) {
	const adenda = sala.pendingAmendment
	if (!adenda) return false
	const firmas = adenda.signatures ?? []
	return adenda.requiredSigners.some(
		(f) => wallets.includes(f) && !firmas.includes(f),
	)
}

function pendiente(
	sala: Room,
	tipo: string,
	titulo: string,
	accion: string,
): PendienteRol {
	return {
		clave: `${tipo}-${sala.projectId}`,
		proyectoId: sala.projectId,
		titulo: `${titulo} · ${sala.name}`,
		accion,
	}
}

function resumenAdmin(salas: Room[], fmt: (v: bigint) => string): ResumenRol {
	const pendientes = salas.flatMap((sala) => {
		const porPagar = sala.deliverables.filter((e) => estado(e) === "approved")
		return porPagar.length > 0
			? [pendiente(sala, "pago", `Pagar lote (${porPagar.length})`, "Pagar")]
			: []
	})
	const lotes = pendientes.length
	return {
		kpis: [
			{
				titulo: "Proyectos activos",
				valor: salas.filter((s) => s.status === "active").length,
				detalle: "Ya activados en Stellar",
			},
			{
				titulo: "Fondos en bóveda",
				valor: fmt(suma(salas.map((s) => s.dashboard?.funded))),
				detalle: "Asegurado por los clientes",
			},
			{
				titulo: "Lotes listos para pagar",
				valor: lotes,
				detalle: "Entregables aprobados",
			},
			{
				titulo: "Borradores",
				valor: salas.filter((s) => s.status === "draft").length,
				detalle: "Pendientes de activar",
			},
		],
		pendientes,
	}
}

function resumenCliente(
	salas: Room[],
	wallets: string[],
	fmt: (v: bigint) => string,
): ResumenRol {
	const todos = salas.flatMap((s) => s.deliverables)
	const porAprobar = todos.filter((e) => estado(e) === "delivered").length
	const porFondear = todos.filter(
		(e) => estado(e) !== "released" && estado(e) !== "cancelled" && !estaFondeado(e),
	).length
	const adendas = salas.filter((s) => firmasPendientes(s, wallets))
	const pendientes = salas.flatMap((sala) => {
		const items: PendienteRol[] = []
		const entregados = sala.deliverables.filter(
			(e) => estado(e) === "delivered",
		).length
		if (entregados > 0)
			items.push(
				pendiente(sala, "aprobar", `Aprobar entregables (${entregados})`, "Revisar"),
			)
		if (firmasPendientes(sala, wallets))
			items.push(
				pendiente(
					sala,
					"adenda",
					`Firmar adenda #${sala.pendingAmendment?.id}`,
					"Firmar",
				),
			)
		const sinFondos = sala.deliverables.filter(
			(e) => estado(e) === "draft" && !estaFondeado(e),
		).length
		if (sala.status === "active" && sinFondos > 0)
			items.push(
				pendiente(sala, "fondear", `Fondear entregables (${sinFondos})`, "Fondear"),
			)
		return items
	})
	return {
		kpis: [
			{
				titulo: "Por aprobar",
				valor: porAprobar,
				detalle: "Entregables esperando tu revisión",
			},
			{
				titulo: "Por fondear",
				valor: porFondear,
				detalle: "Entregables sin respaldo completo",
			},
			{
				titulo: "Adendas por firmar",
				valor: adendas.length,
				detalle: "Cambios que esperan tu firma",
			},
			{
				titulo: "Asegurado",
				valor: fmt(suma(salas.map((s) => s.dashboard?.funded))),
				detalle: "En tus proyectos",
			},
		],
		pendientes,
	}
}

function resumenProveedor(
	salas: Room[],
	wallets: string[],
	fmt: (v: bigint) => string,
): ResumenRol {
	const mios = salas.flatMap((s) => misEntregables(s, wallets))
	const porEntregar = mios.filter((e) => ["funded", "disputed"].includes(estado(e)))
	const porCobrar = mios.filter((e) => estado(e) === "approved")
	const pendientes = salas.flatMap((sala) => {
		const items: PendienteRol[] = []
		const entregar = misEntregables(sala, wallets).filter((e) =>
			["funded", "disputed"].includes(estado(e)),
		).length
		if (entregar > 0)
			items.push(pendiente(sala, "entregar", `Entregar (${entregar})`, "Entregar"))
		return items
	})
	return {
		kpis: [
			{
				titulo: "Asignados a mi wallet",
				valor: mios.length,
				detalle: "Entregables a tu nombre",
			},
			{
				titulo: "Puedo entregar",
				valor: porEntregar.length,
				detalle: "Fondeados y listos",
			},
			{
				titulo: "Por cobrar",
				valor: porCobrar.length,
				detalle: "Aprobados, esperando pago",
			},
			{
				titulo: "Cobrado",
				valor: fmt(
					suma(mios.filter((e) => estado(e) === "released").map((e) => e.amount)),
				),
				detalle: "Entregables pagados",
			},
		],
		pendientes,
	}
}

function resumenArbitro(salas: Room[]): ResumenRol {
	const pendientes = salas.flatMap((sala) => {
		const n = sala.deliverables.filter((e) => estado(e) === "disputed").length
		return n > 0
			? [pendiente(sala, "disputa", `Resolver disputas (${n})`, "Resolver")]
			: []
	})
	const todos = salas.flatMap((s) => s.deliverables)
	return {
		kpis: [
			{
				titulo: "Disputas por resolver",
				valor: todos.filter((e) => estado(e) === "disputed").length,
				detalle: "Esperan tu resolución",
			},
			{
				titulo: "Resueltas",
				valor: todos.filter((e) =>
					(e.disputes ?? []).some((d) => d.action === "resolve"),
				).length,
				detalle: "Con resolución registrada",
			},
			{
				titulo: "Salas",
				valor: salas.length,
				detalle: "Donde eres árbitro",
			},
		],
		pendientes,
	}
}

export function resumenPorRol(
	rol: RolEfectivo,
	salas: Room[],
	wallets: string[],
	fmt: (v: bigint) => string,
): ResumenRol {
	if (rol === "business") return resumenAdmin(salas, fmt)
	if (rol === "client") return resumenCliente(salas, wallets, fmt)
	if (rol === "provider") return resumenProveedor(salas, wallets, fmt)
	return resumenArbitro(salas)
}
