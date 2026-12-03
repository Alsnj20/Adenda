import type { BellDepositStatus, DisputeAction } from "./db/types"
import { appOrigin } from "./auth"

export function corsHeaders(req: Request): Record<string, string> {
	const origin = req.headers.get("origin")
	return {
		...(origin === appOrigin ? {
			"Access-Control-Allow-Origin": origin,
			"Access-Control-Allow-Credentials": "true",
		} : {}),
		Vary: "Origin",
		"Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
		"Access-Control-Allow-Headers": "Content-Type, Authorization",
	}
}

export function jsonResponse(req: Request, body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			"Content-Type": "application/json; charset=utf-8",
			...corsHeaders(req),
		},
	})
}

export function pdfResponse(req: Request, pid: number, pdfBytes: Uint8Array): Response {
	return new Response(pdfBytes, {
		status: 200,
		headers: {
			"Content-Type": "application/pdf",
			"Content-Disposition": `attachment; filename="adenda-proyecto-${pid}.pdf"`,
			"Content-Length": String(pdfBytes.byteLength),
			...corsHeaders(req),
		},
	})
}

export function parseIntParam(raw: string | undefined): number | null {
	if (!raw || !/^\d+$/.test(raw)) return null
	const n = Number(raw)
	return Number.isSafeInteger(n) && n >= 0 ? n : null
}

export function parseOptionalNumber(raw: string | null): number | undefined {
	if (raw === null || raw.trim() === "") return undefined
	const n = Number(raw)
	return Number.isFinite(n) ? n : undefined
}

export async function readJsonBody<T extends Record<string, unknown>>(
	req: Request,
	allowEmpty = false,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
	const text = await req.text()
	if (!text.trim()) {
		return allowEmpty ? { ok: true, data: {} as T } : { ok: false, error: "Request body is required" }
	}
	try {
		const parsed = JSON.parse(text)
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			return { ok: false, error: "Expected JSON object body" }
		}
		return { ok: true, data: parsed as T }
	} catch {
		return { ok: false, error: "Malformed JSON body" }
	}
}

export function isDisputeAction(val: unknown): val is DisputeAction {
	return val === "deliver" || val === "dispute" || val === "resolve"
}

export function isDepositStatus(val: unknown): val is BellDepositStatus {
	return val === "detected" || val === "claimed" || val === "failed" || val === "review" || val === "refunded"
}
