import type { NodeView } from "../../lib/adenda-client"
import { estadoProyecto } from "../proyectos/modelo"
import type { ProyectoListado } from "../proyectos/useProyectos"

export type RolPerspectiva = "empresa" | "cliente" | "subcontratista"

export const ROLES_PERSPECTIVA: Record<
	RolPerspectiva,
	{ etiqueta: string; descripcion: string; rutaInicio: string }
> = {
	empresa: {
		etiqueta: "Empresa",
		descripcion: "Admin / PM",
		rutaInicio: "/overview",
	},
	cliente: {
		etiqueta: "Cliente",
		descripcion: "Fondeador",
		rutaInicio: "/cliente",
	},
	subcontratista: {
		etiqueta: "Subcontratista",
		descripcion: "Proveedor",
		rutaInicio: "/subcontratista",
	},
}

export interface PerfilLocal {
	nombre: string
	correo: string
	rolPredeterminado: RolPerspectiva
}

export interface DestinoRetiroLocal {
	id: string
	etiqueta: string
	detalle: string
	tipo: "banco" | "billetera" | "moneygram"
}

export interface ContactoSquadLocal {
	id: string
	nombre: string
	rol: "Encargado" | "Cliente" | "Admin" | "Árbitro"
	direccion: string
	nota?: string
}

export interface PreferenciasAvisos {
	depositos: boolean
	cambios: boolean
	recordatorios: boolean
}

export interface SolicitudRetiroLocal {
	id: string
	rol: "empresa" | "subcontratista"
	destinoEtiqueta: string
	montoStroops: string
	creadoEn: string
}

export interface ResumenTesoreriaGlobal {
	compromiso: bigint
	asegurado: bigint
	pagado: bigint
	pendientePagar: bigint
	porCobrarCliente: bigint
	enRevision: number
}

export interface IntegranteSquad {
	direccion: string
	nombre: string
	rol: "Encargado" | "Cliente" | "Admin" | "Árbitro"
	proyectos: bigint[]
	origen: "on-chain" | "local"
	idLocal?: string
}

export interface EntregableProveedorItem {
	proyectoId: bigint
	proyectoNombre: string
	nodo: NodeView
	esCancelado: boolean
	tieneAdendaPendiente: boolean
}

export function detectarRolPorRuta(pathname: string): RolPerspectiva | null {
	if (pathname === "/cliente" || pathname.startsWith("/cliente/")) {
		return "cliente"
	}
	if (
		pathname === "/subcontratista" ||
		pathname.startsWith("/subcontratista/")
	) {
		return "subcontratista"
	}
	if (
		pathname === "/overview" ||
		pathname === "/proyectos" ||
		pathname === "/tesoreria" ||
		pathname === "/squads"
	) {
		return "empresa"
	}
	return null
}

export function calcularResumenTesoreria(
	proyectos: ProyectoListado[],
): ResumenTesoreriaGlobal {
	let compromiso = 0n
	let asegurado = 0n
	let pagado = 0n
	let pendientePagar = 0n
	let porCobrarCliente = 0n
	let enRevision = 0

	for (const item of proyectos) {
		if (estadoProyecto(item) === "cancelado") continue
		compromiso += item.tablero.budget
		asegurado += item.tablero.funded
		for (const nodo of item.tablero.nodes) {
			if (nodo.status === "Cancelled") continue
			if (nodo.status === "Released") pagado += nodo.amount
			if (nodo.status === "Approved") pendientePagar += nodo.amount
			if (nodo.status === "Delivered" || nodo.status === "Disputed") {
				enRevision += 1
			}
		}
		if (item.adenda && !item.adenda.executed) {
			const faltante = item.adenda.required_funding - item.adenda.funded_so_far
			if (faltante > 0n) porCobrarCliente += faltante
		}
	}

	return {
		compromiso,
		asegurado,
		pagado,
		pendientePagar,
		porCobrarCliente,
		enRevision,
	}
}

export function extraerIntegrantesSquad(
	proyectos: ProyectoListado[],
	locales: ContactoSquadLocal[],
): IntegranteSquad[] {
	const mapa = new Map<string, IntegranteSquad>()

	const registrar = (
		direccion: string | null | undefined,
		rol: IntegranteSquad["rol"],
		pid: bigint,
	) => {
		if (!direccion) return
		const clave = `${direccion}:${rol}`
		const existente = mapa.get(clave)
		if (existente) {
			if (!existente.proyectos.includes(pid)) {
				existente.proyectos.push(pid)
			}
			return
		}
		const local = locales.find((item) => item.direccion === direccion)
		mapa.set(clave, {
			direccion,
			nombre:
				local?.nombre ||
				`${rol} ${direccion.slice(0, 4)}…${direccion.slice(-4)}`,
			rol,
			proyectos: [pid],
			origen: "on-chain",
			idLocal: local?.id,
		})
	}

	for (const item of proyectos) {
		registrar(item.proyecto.admin, "Admin", item.id)
		registrar(item.proyecto.funder, "Cliente", item.id)
		registrar(item.proyecto.arbiter, "Árbitro", item.id)
		for (const nodo of item.tablero.nodes) {
			if (nodo.status === "Cancelled") continue
			registrar(nodo.payee, "Encargado", item.id)
		}
	}

	for (const contacto of locales) {
		const clave = `${contacto.direccion}:${contacto.rol}`
		if (!mapa.has(clave)) {
			mapa.set(clave, {
				direccion: contacto.direccion,
				nombre: contacto.nombre,
				rol: contacto.rol,
				proyectos: [],
				origen: "local",
				idLocal: contacto.id,
			})
		}
	}

	return Array.from(mapa.values())
}

export function filtrarEntregablesProveedor(
	proyectos: ProyectoListado[],
	direccionProveedor: string,
	nombreProyecto: (pid: bigint) => string,
): EntregableProveedorItem[] {
	const resultado: EntregableProveedorItem[] = []
	for (const item of proyectos) {
		const esCancelado = estadoProyecto(item) === "cancelado"
		for (const nodo of item.tablero.nodes) {
			if (nodo.status === "Cancelled") continue
			if (direccionProveedor && nodo.payee !== direccionProveedor) continue
			resultado.push({
				proyectoId: item.id,
				proyectoNombre: nombreProyecto(item.id),
				nodo,
				esCancelado,
				tieneAdendaPendiente: Boolean(item.adenda && !item.adenda.executed),
			})
		}
	}
	return resultado
}

export function detectarCuelloDeBotella(
	nodos: NodeView[],
): NodeView | undefined {
	const activos = nodos.filter((n) => n.status !== "Cancelled")
	const bloqueadores = new Map<number, number>()
	for (const nodo of activos) {
		for (const dep of nodo.dependencies) {
			bloqueadores.set(dep, (bloqueadores.get(dep) ?? 0) + 1)
		}
	}
	return activos
		.filter((n) => n.status !== "Approved" && n.status !== "Released")
		.sort((a, b) => {
			const diffBloqueo =
				(bloqueadores.get(Number(b.id)) ?? 0) -
				(bloqueadores.get(Number(a.id)) ?? 0)
			if (diffBloqueo !== 0) return diffBloqueo
			return Number(a.deadline - b.deadline)
		})[0]
}

export function rolesEnProyecto(
	item: ProyectoListado,
	direccion?: string,
): string[] {
	if (!direccion) return []
	const roles: string[] = []
	if (item.proyecto.admin === direccion) roles.push("Admin / PM")
	if (item.proyecto.funder === direccion) roles.push("Cliente / Funder")
	if (item.proyecto.arbiter === direccion) roles.push("Árbitro")
	if (item.tablero.nodes.some((n) => n.payee === direccion)) {
		roles.push("Subcontratista")
	}
	return roles
}
