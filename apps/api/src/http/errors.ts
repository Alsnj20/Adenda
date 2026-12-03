import type { Context } from "hono"
import { HTTPException } from "hono/http-exception"
import { z } from "zod"

export class AdendaApiError extends Error {
	readonly status: number

	constructor(status: number, message: string) {
		super(message)
		this.name = "AdendaApiError"
		this.status = status
	}
}

function zodFirstMessage(err: object): string | null {
	if (!("issues" in err) || !Array.isArray(err.issues)) return null
	const first = err.issues[0]
	if (typeof first !== "object" || first === null || !("message" in first))
		return null
	return typeof first.message === "string" && first.message.length > 0
		? first.message
		: null
}

function isZodLike(err: unknown): err is object {
	if (err instanceof z.ZodError) return true
	if (typeof err !== "object" || err === null) return false
	if (!("name" in err) || err.name !== "$ZodError") return false
	return "issues" in err
}

export function errorMessage(err: unknown): string {
	if (err instanceof AdendaApiError) return err.message
	if (err instanceof HTTPException) return err.message
	if (isZodLike(err)) return zodFirstMessage(err) ?? "Solicitud inválida."
	return "Error interno del servidor."
}

function errorStatus(err: unknown): number {
	if (err instanceof AdendaApiError) return err.status
	if (err instanceof HTTPException) return err.status
	if (isZodLike(err)) return 400
	return 500
}
export function onError(err: Error, c: Context): Response {
	const status = errorStatus(err)
	if (status === 500) {
		console.error("[adenda-api] unhandled error:", err)
		return c.json({ error: { message: "Error interno del servidor." } }, 500)
	}
	return c.json({ error: { message: errorMessage(err) } }, status as 400)
}

export function notFound(c: Context): Response {
	return c.json({ error: { message: "No encontrado." } }, 404)
}
