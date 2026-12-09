import { z } from "zod"
import { ADENDA_ERROR_CODES } from "./constants"
import type { AdendaErrorInfo } from "./interfaces"
import { ADENDA_ERROR_MESSAGES } from "./labels"

export const adendaErrorCodeSchema = z.number({
	error: "El código de error debe ser un número.",
})

export const adendaErrorInfoSchema = z.object({
	msg: z.string({ error: "El mensaje debe ser un texto." }),
	action: z.string({ error: "La acción debe ser un texto." }),
})

/**
 * Canonical lookup: returns the `{ msg, action }` entry for a contract
 * error code, or a generic fallback for unknown codes.
 */
export function adendaError(code: number): AdendaErrorInfo {
	return (
		ADENDA_ERROR_CODES[code] ?? {
			msg: `Error del contrato (#${code})`,
			action: "Reintenta o recarga la página.",
		}
	)
}

/** Legacy alias of {@link adendaError}. */
export function getAdendaErrorInfo(code: number): AdendaErrorInfo {
	return adendaError(code)
}

const CONTRACT_ERROR_REGEX = /Error\(\s*Contract\s*,\s*#(\d+)\s*\)/i

function collectErrorText(err: unknown): string {
	if (typeof err === "string") return err
	if (err instanceof Error) {
		const extra = (err as Error & { cause?: unknown }).cause
		return extra ? `${err.message} ${collectErrorText(extra)}` : err.message
	}
	if (err && typeof err === "object") {
		const obj = err as Record<string, unknown>
		const parts: string[] = []
		for (const key of ["message", "error", "detail", "reason", "result"]) {
			if (key in obj && obj[key] != null) {
				parts.push(collectErrorText(obj[key]))
			}
		}
		if (parts.length > 0) return parts.join(" | ")
		try {
			return JSON.stringify(err)
		} catch {
			return String(err)
		}
	}
	return String(err ?? "")
}

export function parseAdendaError(err: unknown): {
	code: number | null
	message: string
} {
	const raw = collectErrorText(err)
	const match = CONTRACT_ERROR_REGEX.exec(raw)

	if (match) {
		const code = Number(match[1])
		const known = ADENDA_ERROR_MESSAGES[code]
		if (known) {
			return { code, message: known }
		}
		return {
			code,
			message: `Error del contrato (#${code}). Reintenta o recarga.`,
		}
	}

	const lower = raw.toLowerCase()
	if (
		lower.includes("user declined") ||
		lower.includes("rejected") ||
		lower.includes("cancel")
	) {
		return {
			code: null,
			message: "Operación cancelada en la wallet.",
		}
	}

	if (lower.includes("network") || lower.includes("fetch")) {
		return {
			code: null,
			message: "Error de conexión con la red Stellar. Intenta nuevamente.",
		}
	}

	if (raw.trim().length > 0) {
		return {
			code: null,
			message: raw.trim(),
		}
	}

	return {
		code: null,
		message: "Ocurrió un error inesperado. Reintenta o recarga.",
	}
}
