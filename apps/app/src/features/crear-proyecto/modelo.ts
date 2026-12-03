import { parseUsdc } from "../../lib/adenda-format"
import { ANDESTECH_PRESET } from "../../lib/adenda-meta"

export type PasoCreacion = 1 | 2 | 3

export interface NodeDraft {
	localId: number
	title: string
	description: string
	payee: string
	amountUsdc: string
	deadlineDate: string
	dependenciesCsv: string
	createdNodeId?: bigint
}

export interface ResumenBorradores {
	totalStroops: bigint
	cantidad: number
	registrados: number
	tieneCiclos: boolean
	errorDependencias: boolean
	partes: Array<{ id: number; etiqueta: string; stroops: bigint | null }>
}

export function futureDateIso(daysFromNow: number): string {
	const d = new Date(Date.now() + daysFromNow * 86_400_000)
	return d.toISOString().slice(0, 10)
}

export function dateIsoToUnixSeconds(dateStr: string): bigint {
	const ms = Date.parse(`${dateStr}T23:59:59Z`)
	if (Number.isNaN(ms)) {
		throw new Error(`Fecha inválida: "${dateStr}"`)
	}
	return BigInt(Math.floor(ms / 1000))
}

export function parseDepsCsv(csv: string): bigint[] {
	const trimmed = csv.trim()
	if (!trimmed) return []
	return trimmed
		.split(",")
		.map((part) => part.trim())
		.filter(Boolean)
		.map((part) => {
			if (!/^\d+$/.test(part)) {
				throw new Error(`Dependencia inválida: "${part}" (usa IDs numéricos)`)
			}
			return BigInt(part)
		})
}

export function crearBorradorVacio(localId: number): NodeDraft {
	return {
		localId,
		title: "",
		description: "",
		payee: "",
		amountUsdc: "1000",
		deadlineDate: futureDateIso(30),
		dependenciesCsv: "",
	}
}

export function crearBorradoresAndesTech(
	env: Record<string, string | undefined>,
): NodeDraft[] {
	const presetPayees = [
		env.PUBLIC_DEMO_DATOS || "",
		env.PUBLIC_DEMO_DISENO || "",
		env.PUBLIC_DEMO_AUDITORIA || "",
		env.PUBLIC_DEMO_REDACCION || "",
	]
	const presetDeps = ["", "1", "1, 2", ""]
	const presetDays = [30, 45, 60, 40]

	return ANDESTECH_PRESET.nodes.map((n, idx) => ({
		localId: n.nid,
		title: n.title,
		description: n.description ?? "",
		payee: presetPayees[idx] ?? "",
		amountUsdc: String(n.defaultAmountUsdc),
		deadlineDate: futureDateIso(presetDays[idx] ?? 30),
		dependenciesCsv: presetDeps[idx] ?? "",
	}))
}

export function validarBorradoresPendientes(drafts: NodeDraft[]): void {
	for (const d of drafts) {
		if (!d.payee.trim()) {
			throw new Error(
				`Falta la dirección del proveedor en "${d.title || `Nodo #${d.localId}`}".`,
			)
		}
		const amt = parseUsdc(d.amountUsdc)
		if (amt <= 0n) {
			throw new Error(
				`El monto debe ser mayor a 0 en "${d.title || `Nodo #${d.localId}`}".`,
			)
		}
		dateIsoToUnixSeconds(d.deadlineDate)
		parseDepsCsv(d.dependenciesCsv)
	}
}

function detectarCiclo(edges: Map<number, number[]>): boolean {
	const estado = new Map<number, 1 | 2>()
	const visitar = (nodo: number): boolean => {
		const actual = estado.get(nodo)
		if (actual === 1) return true
		if (actual === 2) return false
		estado.set(nodo, 1)
		for (const dep of edges.get(nodo) ?? []) {
			if (edges.has(dep) && visitar(dep)) return true
		}
		estado.set(nodo, 2)
		return false
	}
	for (const nodo of edges.keys()) {
		if (visitar(nodo)) return true
	}
	return false
}

export function resumirBorradores(drafts: NodeDraft[]): ResumenBorradores {
	let totalStroops = 0n
	let registrados = 0
	let errorDependencias = false
	const edges = new Map<number, number[]>()

	const partes = drafts.map((draft, idx) => {
		const id = idx + 1
		if (draft.createdNodeId != null) registrados += 1

		let stroops: bigint | null = null
		try {
			const parsed = parseUsdc(draft.amountUsdc)
			if (parsed > 0n) {
				stroops = parsed
				totalStroops += parsed
			}
		} catch {
			stroops = null
		}

		try {
			const deps = parseDepsCsv(draft.dependenciesCsv).map((d) => Number(d))
			edges.set(id, deps)
		} catch {
			errorDependencias = true
			edges.set(id, [])
		}

		return {
			id,
			etiqueta: draft.title.trim() || `Entregable #${id}`,
			stroops,
		}
	})

	return {
		totalStroops,
		cantidad: drafts.length,
		registrados,
		tieneCiclos: detectarCiclo(edges),
		errorDependencias,
		partes,
	}
}
