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
	return (
		typeof err === "object" &&
		err !== null &&
		"name" in err &&
		err.name === "$ZodError" &&
		"issues" in err
	)
}

export function errorMessage(err: unknown): string {
	if (err instanceof AdendaApiError) return err.message
	if (err instanceof HTTPException) return err.message
	if (isZodLike(err)) return zodFirstMessage(err) ?? "Invalid request."
	return "Internal server error."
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
		return c.json({ error: "Internal server error." }, 500)
	}
	return c.json({ error: errorMessage(err) }, status as 400)
}

export function notFound(c: Context): Response {
	return c.json({ error: "Not found" }, 404)
}
