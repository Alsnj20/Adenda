import type { Role } from "../room-api"

export type RolEfectivo = "business" | "client" | "arbiter" | "provider"

export type ClaveIcono =
	| "overview"
	| "proyectos"
	| "tesoreria"
	| "squads"
	| "configuracion"

export interface ItemNav {
	ruta: string
	etiqueta: string
	icono: ClaveIcono
}

const prioridad: RolEfectivo[] = ["business", "client", "arbiter", "provider"]

export const etiquetasRolEfectivo: Record<RolEfectivo, string> = {
	business: "Admin",
	client: "Cliente",
	arbiter: "Árbitro",
	provider: "Proveedor",
}

export function derivarRolEfectivo(
	roles: (Role | undefined)[],
	esAdmin: boolean,
): RolEfectivo {
	if (esAdmin) return "business"
	for (const rol of prioridad) {
		if (roles.includes(rol)) return rol
	}
	return "client"
}

const configuracion: ItemNav = {
	ruta: "/configuracion",
	etiqueta: "Configuración",
	icono: "configuracion",
}

const navegacion: Record<RolEfectivo, ItemNav[]> = {
	business: [
		{ ruta: "/overview", etiqueta: "Overview", icono: "overview" },
		{ ruta: "/proyectos", etiqueta: "Proyectos", icono: "proyectos" },
		{ ruta: "/tesoreria", etiqueta: "Tesorería", icono: "tesoreria" },
		{ ruta: "/squads", etiqueta: "Squads", icono: "squads" },
		configuracion,
	],
	client: [
		{ ruta: "/overview", etiqueta: "Resumen", icono: "overview" },
		{ ruta: "/proyectos", etiqueta: "Mis proyectos", icono: "proyectos" },
		{ ruta: "/depositos", etiqueta: "Depósitos", icono: "tesoreria" },
		configuracion,
	],
	provider: [
		{ ruta: "/overview", etiqueta: "Resumen", icono: "overview" },
		{ ruta: "/entregables", etiqueta: "Mis entregables", icono: "squads" },
		{ ruta: "/proyectos", etiqueta: "Mis proyectos", icono: "proyectos" },
		configuracion,
	],
	arbiter: [
		{ ruta: "/overview", etiqueta: "Resumen", icono: "overview" },
		{ ruta: "/disputas", etiqueta: "Disputas", icono: "squads" },
		{ ruta: "/proyectos", etiqueta: "Mis proyectos", icono: "proyectos" },
		configuracion,
	],
}

export function navPorRol(rol: RolEfectivo): ItemNav[] {
	return navegacion[rol]
}

export function puedeCrearProyectos(rol: RolEfectivo): boolean {
	return rol === "business"
}
