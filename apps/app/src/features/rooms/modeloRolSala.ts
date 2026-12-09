import type { Role } from "./room-api"

export type RolEfectivoSala = "business" | "client" | "arbiter" | "provider"

export type RolUnirse = "client" | "provider" | "arbiter"

export type ClaveIconoNav =
	| "overview"
	| "proyectos"
	| "tesoreria"
	| "squads"
	| "configuracion"

export interface ItemNavSala {
	ruta: string
	etiqueta: string
	icono: ClaveIconoNav
	esConfiguracion?: boolean
}

const PRIORIDAD_ROLES: RolEfectivoSala[] = [
	"business",
	"client",
	"arbiter",
	"provider",
]

const ACTORES_PROVEEDOR = ["datos", "diseno", "auditoria", "redaccion"] as const

export function derivarRolEfectivoSala(
	empresa: boolean,
	roles: (Role | undefined)[],
): RolEfectivoSala {
	if (empresa) return "business"
	for (const rol of PRIORIDAD_ROLES) {
		if (roles.includes(rol)) return rol
	}
	return "client"
}

export const ETIQUETA_ROL_SALA: Record<RolEfectivoSala, string> = {
	business: "Empresa / Admin",
	client: "Cliente",
	arbiter: "Árbitro",
	provider: "Proveedor",
}

export const CLASE_BADGE_ROL_SALA: Record<RolEfectivoSala, string> = {
	business: "bg-navegacion text-accion",
	client: "bg-rosa/20 text-texto",
	provider: "bg-aqua/25 text-texto",
	arbiter: "bg-uva/20 text-texto",
}

const ITEM_CONFIGURACION: ItemNavSala = {
	ruta: "/configuracion",
	etiqueta: "Configuración",
	icono: "configuracion",
	esConfiguracion: true,
}

const NAVEGACION_POR_ROL: Record<RolEfectivoSala, ItemNavSala[]> = {
	business: [
		{ ruta: "/overview", etiqueta: "Overview", icono: "overview" },
		{ ruta: "/proyectos", etiqueta: "Proyectos", icono: "proyectos" },
		{ ruta: "/tesoreria", etiqueta: "Tesorería", icono: "tesoreria" },
		{ ruta: "/squads", etiqueta: "Squads", icono: "squads" },
		ITEM_CONFIGURACION,
	],
	client: [
		{ ruta: "/overview", etiqueta: "Resumen", icono: "overview" },
		{ ruta: "/proyectos", etiqueta: "Mis proyectos", icono: "proyectos" },
		{ ruta: "/depositos", etiqueta: "Depósitos", icono: "tesoreria" },
		ITEM_CONFIGURACION,
	],
	provider: [
		{ ruta: "/overview", etiqueta: "Resumen", icono: "overview" },
		{ ruta: "/entregables", etiqueta: "Mis entregables", icono: "squads" },
		{ ruta: "/proyectos", etiqueta: "Mis proyectos", icono: "proyectos" },
		ITEM_CONFIGURACION,
	],
	arbiter: [
		{ ruta: "/overview", etiqueta: "Resumen", icono: "overview" },
		{ ruta: "/disputas", etiqueta: "Disputas", icono: "squads" },
		{ ruta: "/proyectos", etiqueta: "Mis proyectos", icono: "proyectos" },
		ITEM_CONFIGURACION,
	],
}

export function navItemsPorRol(rol: RolEfectivoSala): ItemNavSala[] {
	return NAVEGACION_POR_ROL[rol]
}

export function puedeCrearProyecto(rol: RolEfectivoSala): boolean {
	return rol === "business"
}

export function actorKeyringParaRolJoin(
	role: RolUnirse,
	providerCount = 0,
): string {
	if (role === "client") return "cliente"
	if (role === "arbiter") return "arbiter"
	return ACTORES_PROVEEDOR[providerCount] ?? "datos"
}

export function subtituloResumenPorRol(rol: RolEfectivoSala): string {
	if (rol === "business") {
		return "Bóveda global, lotes listos para pagar y estado de tus salas."
	}
	if (rol === "client") {
		return "Entregables por aprobar, depósitos pendientes y adendas por firmar."
	}
	if (rol === "provider") {
		return "Tus entregables asignados, entregas listas y cobros acumulados."
	}
	return "Disputas abiertas esperando tu resolución y salas asignadas."
}
