import { shortAddr } from "../../lib/adenda-format"

export interface BeneficiarioResoluble {
	email: string
	wallets: readonly string[]
}

export interface NodoAgrupable {
	payee?: string | null
	amount?: bigint | string | number | null
}

export interface GrupoPorBeneficiario<T extends NodoAgrupable> {
	/** Payee address, or "" when the node has no payee. */
	clave: string
	/** Member email when the payee matches a linked wallet, else short address. */
	etiqueta: string
	email?: string
	nodos: T[]
	cantidad: number
	subtotal: bigint
}

function montoDe(nodo: NodoAgrupable): bigint {
	const { amount } = nodo
	try {
		if (typeof amount === "bigint") return amount < 0n ? 0n : amount
		if (typeof amount === "number")
			return Number.isFinite(amount) && amount > 0
				? BigInt(Math.trunc(amount))
				: 0n
		if (typeof amount === "string" && /^\d+$/.test(amount.trim())) {
			return BigInt(amount.trim())
		}
	} catch {
		// Malformed amounts never break grouping; they count as zero.
	}
	return 0n
}

/**
 * Groups nodes by payee so project views can render one section per
 * beneficiary with count + subtotal headers. Payees are resolved to member
 * emails through their linked wallets; unknown payees fall back to the
 * short address and nodes without payee go under "Sin asignar".
 */
export function agruparNodosPorBeneficiario<T extends NodoAgrupable>(
	nodos: readonly T[],
	miembros: readonly BeneficiarioResoluble[] = [],
): GrupoPorBeneficiario<T>[] {
	const grupos = new Map<string, GrupoPorBeneficiario<T>>()
	for (const nodo of nodos) {
		const payee = typeof nodo.payee === "string" ? nodo.payee : ""
		let grupo = grupos.get(payee)
		if (!grupo) {
			const miembro = payee
				? miembros.find((m) => m.wallets.includes(payee))
				: undefined
			grupo = {
				clave: payee,
				etiqueta: !payee ? "Sin asignar" : (miembro?.email ?? shortAddr(payee)),
				...(miembro ? { email: miembro.email } : {}),
				nodos: [],
				cantidad: 0,
				subtotal: 0n,
			}
			grupos.set(payee, grupo)
		}
		grupo.nodos.push(nodo)
		grupo.cantidad += 1
		grupo.subtotal += montoDe(nodo)
	}
	return [...grupos.values()].sort(
		(a, b) =>
			(b.subtotal > a.subtotal ? 1 : b.subtotal < a.subtotal ? -1 : 0) ||
			a.etiqueta.localeCompare(b.etiqueta),
	)
}
