import type { NodeView } from "../../lib/adenda-client"
import { USDC_SCALE } from "../../lib/adenda-format"

export interface ExistingNodeDraft {
	selected: boolean
	amountStr: string
	deadlineDate: string
	editDeps: boolean
	deps: bigint[]
}

export interface NewNodeDraft {
	key: string
	payee: string
	amountStr: string
	deadlineDate: string
	deps: bigint[]
}

export const SECONDS_PER_DAY = 86_400n

export function stroopsToInput(stroops: bigint): string {
	const whole = stroops / USDC_SCALE
	const rem = stroops % USDC_SCALE
	if (rem === 0n) return whole.toString()
	const frac = rem.toString().padStart(7, "0").replace(/0+$/, "")
	return `${whole.toString()}.${frac}`
}

export function unixToDateInput(unixSec: bigint): string {
	const secs = Number(unixSec)
	if (!Number.isFinite(secs) || secs <= 0) {
		return new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
	}
	return new Date(secs * 1000).toISOString().slice(0, 10)
}

export function dateInputToUnix(dateStr: string): bigint {
	const trimmed = dateStr.trim()
	if (!trimmed) throw new Error("Debes indicar una fecha límite válida.")
	const ms = Date.parse(`${trimmed}T23:59:59Z`)
	if (Number.isNaN(ms)) throw new Error(`Fecha inválida: "${dateStr}"`)
	return BigInt(Math.floor(ms / 1000))
}

export function makeDefaultDrafts(
	nodes: readonly NodeView[],
): Record<string, ExistingNodeDraft> {
	const map: Record<string, ExistingNodeDraft> = {}
	for (const n of nodes) {
		map[n.id.toString()] = {
			selected: false,
			amountStr: stroopsToInput(n.amount),
			deadlineDate: unixToDateInput(n.deadline),
			editDeps: false,
			deps: (n.dependencies ?? []).map((d) => BigInt(d)),
		}
	}
	return map
}
