import type { Context, MiddlewareHandler } from "hono"
import { appOrigin } from "../auth"
import type { DisputeAction } from "../db/types"
import { AdendaApiError } from "./errors"

export interface Identity {
	userId: string
	email: string
	wallets: string[]
	sessionId: string
}

export interface AppEnv {
	Variables: {
		user: Identity
	}
}

export const uuidPattern = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"

export const isUuid = (value: unknown): value is string =>
	typeof value === "string" && new RegExp(`^${uuidPattern}$`, "i").test(value)

export const str = (value: unknown): string => (typeof value === "string" ? value.trim() : "")

export const integerId = (value: unknown): value is string =>
	typeof value === "string" && /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(Number(value))

export function isDisputeAction(val: unknown): val is DisputeAction {
	return val === "deliver" || val === "dispute" || val === "resolve"
}

export async function readJsonBody<T extends Record<string, unknown>>(
	c: Context,
	allowEmpty = false,
): Promise<T> {
	const text = await c.req.text()
	if (!text.trim()) {
		if (allowEmpty) return {} as T
		throw new AdendaApiError(400, "Request body is required")
	}
	try {
		const parsed = JSON.parse(text)
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			throw new AdendaApiError(400, "Expected JSON object body")
		}
		return parsed as T
	} catch (error) {
		if (error instanceof AdendaApiError) throw error
		throw new AdendaApiError(400, "Malformed JSON body")
	}
}

export const corsAndOriginGuard: MiddlewareHandler = async (c, next) => {
	const origin = c.req.header("origin")
	const authOrigin = new URL(process.env.AUTH_BASE_URL || appOrigin).origin
	const allowed = origin === appOrigin || origin === authOrigin
	if (c.req.method === "OPTIONS") {
		const headers: Record<string, string> = {
			Vary: "Origin",
			"Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
			"Access-Control-Allow-Headers": "Content-Type, Authorization",
		}
		if (origin && allowed) {
			headers["Access-Control-Allow-Origin"] = origin
			headers["Access-Control-Allow-Credentials"] = "true"
		}
		return new Response(null, { status: 204, headers })
	}
	if (origin && !allowed && c.req.method !== "GET") {
		return c.json({ error: "Untrusted origin" }, 403)
	}
	await next()
	c.header("Vary", "Origin")
	if (origin && allowed) {
		c.header("Access-Control-Allow-Origin", origin)
		c.header("Access-Control-Allow-Credentials", "true")
	}
}
