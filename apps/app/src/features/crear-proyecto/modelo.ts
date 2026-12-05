import { parseUsdc, USDC_SCALE } from "../../lib/adenda-format"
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

/**
 * Formatea stroops (7 decimales) a string USDC editable por el wizard.
 */
export function stroopsAUdcInput(stroops: bigint): string {
	if (stroops <= 0n) return "0"
	const whole = stroops / USDC_SCALE
	const rest = stroops % USDC_SCALE
	if (rest === 0n) return whole.toString()
	const frac = rest.toString().padStart(7, "0").replace(/0+$/, "")
	return `${whole.toString()}.${frac}`
}

/**
 * Plantilla "Esquema 50/50": dos nodos vinculados (anticipo 50% + entrega 50%
 * con arista de dependencia 2 -> 1). La división es exacta en stroops, sin
 * polvo: el primer nodo usa floor(total / 2) y el segundo absorbe el resto
 * (total - floor), así los montos siempre suman el total.
 */
export function crearBorradoresMitadMitad(
	totalUsdc: string,
	payee: string,
	payeeEntrega?: string,
): NodeDraft[] {
	const total = parseUsdc(totalUsdc)
	if (total <= 0n) {
		throw new Error("El monto total debe ser mayor a 0 para el esquema 50/50.")
	}
	const proveedor = payee.trim()
	if (!proveedor) {
		throw new Error("Falta la dirección del proveedor para el esquema 50/50.")
	}
	const proveedorEntrega = payeeEntrega?.trim() || proveedor
	const anticipo = total / 2n
	const entrega = total - anticipo
	return [
		{
			...crearBorradorVacio(1),
			title: "Anticipo 50%",
			description: "Anticipo del 50% para iniciar el trabajo.",
			payee: proveedor,
			amountUsdc: stroopsAUdcInput(anticipo),
			dependenciesCsv: "",
		},
		{
			...crearBorradorVacio(2),
			title: "Entrega 50%",
			description: "Pago del 50% restante contra entrega final.",
			payee: proveedorEntrega,
			amountUsdc: stroopsAUdcInput(entrega),
			deadlineDate: futureDateIso(60),
			dependenciesCsv: "1",
		},
	]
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
