export interface AdendaErrorInfo {
	msg: string
	action: string
}

/**
 * Structured error table for all 20 `AdendaError` contract codes
 * (`101`–`103`, `201`–`203`, `301`–`307`, `401`–`407`).
 */
export const ADENDA_ERRORS: Record<number, AdendaErrorInfo> = {
	// 1xx: storage lookups
	101: {
		msg: "Proyecto inexistente",
		action: "Revisa el ID o recarga.",
	},
	102: {
		msg: "Nodo inexistente",
		action: "Recarga el tablero.",
	},
	103: {
		msg: "Adenda inexistente",
		action: "Recarga las propuestas pendientes.",
	},

	// 2xx: DAG validation
	201: {
		msg: "Dependencia circular detectada",
		action: "Elige dependencias que no cierren un ciclo.",
	},
	202: {
		msg: "Dependencia inexistente",
		action: "Recarga el grafo y verifica los nodos previos.",
	},
	203: {
		msg: "Dependencia sin aprobar",
		action: "Aprueba primero los nodos previos en orden del DAG.",
	},

	// 3xx: amendment & authorization flow
	301: {
		msg: "No eres firmante requerido",
		action: "Solo el fondeador y los proveedores afectados firman esta adenda.",
	},
	302: {
		msg: "Ya firmaste esta adenda",
		action: "Espera la firma del resto de participantes.",
	},
	303: {
		msg: "Adenda ya ejecutada",
		action: "Recarga el tablero: el proyecto ya avanzó de versión.",
	},
	304: {
		msg: "Cambio inválido",
		action: "Revisa los nodos destino, beneficiarios y estados permitidos.",
	},
	305: {
		msg: "No autorizado",
		action: "Conecta la wallet con el rol correcto para esta acción.",
	},
	306: {
		msg: "Monto inválido",
		action: "Ingresa un monto mayor a 0 sin desbordamiento.",
	},
	307: {
		msg: "Fecha límite en el pasado",
		action: "Elige una fecha futura para el entregable.",
	},

	// 4xx: settlement & vault custody
	401: {
		msg: "Nodo no aprobable o no liberable",
		action: "Verifica que esté fondeado al 100% y en el estado correcto.",
	},
	402: {
		msg: "Excede el fondeo requerido",
		action: "Fondea únicamente hasta cubrir el monto pendiente.",
	},
	403: {
		msg: "Bóveda sin saldo suficiente",
		action: "El balance USDC del contrato no cubre esta operación.",
	},
	404: {
		msg: "Depósito push no comprobado",
		action: "Asegúrate de que la transferencia USDC a la dirección W… esté confirmada en la red.",
	},
	405: {
		msg: "Ventana de revisión de 7 días activa",
		action: "Todavía está activa la ventana de revisión de 7 días; aún no se puede auto-aprobar.",
	},
	406: {
		msg: "Ventana de revisión de 7 días vencida",
		action: "La ventana de revisión de 7 días ya venció; ya no se puede objetar esta entrega.",
	},
	407: {
		msg: "Entregable sin disputa",
		action: "Este entregable no se encuentra en estado de disputa.",
	},
}

/**
 * Single-string Spanish message map for all 20 `AdendaError` codes.
 */
export const ADENDA_ERROR_MESSAGES: Record<number, string> = Object.fromEntries(
	Object.entries(ADENDA_ERRORS).map(([code, info]) => [
		Number(code),
		`${info.msg}. ${info.action}`,
	]),
)

export function getAdendaErrorInfo(code: number): AdendaErrorInfo {
	return (
		ADENDA_ERRORS[code] ?? {
			msg: `Error del contrato (#${code})`,
			action: "Reintenta o recarga la página.",
		}
	)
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

/**
 * Extract a contract `AdendaError` code (`Error(Contract, #NNN)`) from Stellar RPC,
 * simulation, or wallet errors and return a user-friendly Spanish message.
 */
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
