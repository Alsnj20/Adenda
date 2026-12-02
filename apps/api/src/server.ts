import { createDb, type AdendaDb, type DisputeAction } from "./db"
import {
	generateProjectReportPdf,
	type FinancialSummaryInput,
	type OnChainAmendmentSnapshot,
	type OnChainDashboardSnapshot,
	type OnChainProjectSnapshot,
} from "./pdf"

function corsHeaders(req: Request): Record<string, string> {
	const origin = req.headers.get("origin")
	const allowOrigin = origin === "http://localhost:5173" ? origin : "*"
	return {
		"Access-Control-Allow-Origin": allowOrigin,
		"Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
		"Access-Control-Allow-Headers": "Content-Type, Authorization",
	}
}

function jsonResponse(
	req: Request,
	body: unknown,
	status = 200,
): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			"Content-Type": "application/json; charset=utf-8",
			...corsHeaders(req),
		},
	})
}

function pdfResponse(req: Request, pid: number, pdfBytes: Uint8Array): Response {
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

function parseIntParam(raw: string | undefined): number | null {
	if (!raw || !/^\d+$/.test(raw)) return null
	const n = Number(raw)
	return Number.isSafeInteger(n) && n >= 0 ? n : null
}

function parseOptionalNumber(raw: string | null): number | undefined {
	if (raw === null || raw.trim() === "") return undefined
	const n = Number(raw)
	return Number.isFinite(n) ? n : undefined
}

async function readJsonBody<T extends Record<string, unknown>>(
	req: Request,
	allowEmpty = false,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
	const text = await req.text()
	if (!text.trim()) {
		if (allowEmpty) return { ok: true, data: {} as T }
		return { ok: false, error: "Request body is required" }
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

function isDisputeAction(val: unknown): val is DisputeAction {
	return val === "deliver" || val === "dispute" || val === "resolve"
}

export function createApp(db: AdendaDb) {
	return {
		async fetch(req: Request): Promise<Response> {
			if (req.method === "OPTIONS") {
				return new Response(null, { status: 204, headers: corsHeaders(req) })
			}

			const url = new URL(req.url)
			const pathname = url.pathname.replace(/\/+$/, "") || "/"

			// GET /api/health
			if (req.method === "GET" && pathname === "/api/health") {
				return jsonResponse(req, {
					ok: true,
					db: "sqlite",
					projects: db.countProjects(),
				})
			}

			// GET /api/projects
			if (req.method === "GET" && pathname === "/api/projects") {
				return jsonResponse(req, {
					projects: db.listProjects(),
				})
			}

			// GET /api/projects/:pid/bundle
			const bundleMatch = pathname.match(/^\/api\/projects\/(\d+)\/bundle$/)
			if (req.method === "GET" && bundleMatch) {
				const pid = parseIntParam(bundleMatch[1])
				if (pid === null) return jsonResponse(req, { error: "Invalid pid" }, 400)
				return jsonResponse(req, db.getBundle(pid))
			}

			// PUT /api/projects/:pid/meta
			const metaMatch = pathname.match(/^\/api\/projects\/(\d+)\/meta$/)
			if (req.method === "PUT" && metaMatch) {
				const pid = parseIntParam(metaMatch[1])
				if (pid === null) return jsonResponse(req, { error: "Invalid pid" }, 400)

				const parsed = await readJsonBody<{
					name?: unknown
					client?: unknown
					description?: unknown
					createdAt?: unknown
				}>(req)
				if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)

				const name = typeof parsed.data.name === "string" ? parsed.data.name.trim() : ""
				const client =
					typeof parsed.data.client === "string" ? parsed.data.client.trim() : ""
				if (!name || !client) {
					return jsonResponse(
						req,
						{ error: "Fields 'name' and 'client' are required" },
						400,
					)
				}

				const project = db.upsertProject({
					pid,
					name,
					client,
					description:
						typeof parsed.data.description === "string" ? parsed.data.description : "",
					createdAt:
						typeof parsed.data.createdAt === "string"
							? parsed.data.createdAt
							: undefined,
				})
				return jsonResponse(req, { ok: true, project })
			}

			// PUT /api/projects/:pid/nodes/:nid
			const nodeMatch = pathname.match(/^\/api\/projects\/(\d+)\/nodes\/(\d+)$/)
			if (req.method === "PUT" && nodeMatch) {
				const pid = parseIntParam(nodeMatch[1])
				const nid = parseIntParam(nodeMatch[2])
				if (pid === null || nid === null) {
					return jsonResponse(req, { error: "Invalid pid or nid" }, 400)
				}

				const parsed = await readJsonBody<{
					title?: unknown
					description?: unknown
					evidenceURIs?: unknown
				}>(req)
				if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)

				const title =
					typeof parsed.data.title === "string" ? parsed.data.title.trim() : ""
				if (!title) {
					return jsonResponse(req, { error: "Field 'title' is required" }, 400)
				}

				const evidenceURIs = Array.isArray(parsed.data.evidenceURIs)
					? parsed.data.evidenceURIs.filter((u): u is string => typeof u === "string")
					: []

				const node = db.upsertNode({
					pid,
					nid,
					title,
					description:
						typeof parsed.data.description === "string" ? parsed.data.description : "",
					evidenceURIs,
				})
				return jsonResponse(req, { ok: true, node })
			}

			// PUT /api/projects/:pid/amendments/:aid
			const amendMatch = pathname.match(/^\/api\/projects\/(\d+)\/amendments\/(\d+)$/)
			if (req.method === "PUT" && amendMatch) {
				const pid = parseIntParam(amendMatch[1])
				const aid = parseIntParam(amendMatch[2])
				if (pid === null || aid === null) {
					return jsonResponse(req, { error: "Invalid pid or aid" }, 400)
				}

				const parsed = await readJsonBody<{
					title?: unknown
					rationale?: unknown
					createdAt?: unknown
				}>(req)
				if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)

				const title =
					typeof parsed.data.title === "string" ? parsed.data.title.trim() : ""
				if (!title) {
					return jsonResponse(req, { error: "Field 'title' is required" }, 400)
				}

				const amendment = db.upsertAmendment({
					pid,
					aid,
					title,
					rationale:
						typeof parsed.data.rationale === "string" ? parsed.data.rationale : "",
					createdAt:
						typeof parsed.data.createdAt === "string"
							? parsed.data.createdAt
							: undefined,
				})
				return jsonResponse(req, { ok: true, amendment })
			}

			// POST /api/projects/:pid/nodes/:nid/disputes
			const disputeMatch = pathname.match(
				/^\/api\/projects\/(\d+)\/nodes\/(\d+)\/disputes$/,
			)
			if (req.method === "POST" && disputeMatch) {
				const pid = parseIntParam(disputeMatch[1])
				const nid = parseIntParam(disputeMatch[2])
				if (pid === null || nid === null) {
					return jsonResponse(req, { error: "Invalid pid or nid" }, 400)
				}

				const parsed = await readJsonBody<{
					actor?: unknown
					action?: unknown
					note?: unknown
					evidenceUri?: unknown
					createdAt?: unknown
				}>(req)
				if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)

				const actor =
					typeof parsed.data.actor === "string" ? parsed.data.actor.trim() : ""
				const note =
					typeof parsed.data.note === "string" ? parsed.data.note.trim() : ""
				if (!actor || !note) {
					return jsonResponse(
						req,
						{ error: "Fields 'actor' and 'note' are required" },
						400,
					)
				}
				if (!isDisputeAction(parsed.data.action)) {
					return jsonResponse(
						req,
						{ error: "Field 'action' must be one of: deliver, dispute, resolve" },
						400,
					)
				}

				const dispute = db.addDispute({
					pid,
					nid,
					actor,
					action: parsed.data.action,
					note,
					evidenceUri:
						typeof parsed.data.evidenceUri === "string"
							? parsed.data.evidenceUri.trim()
							: "",
					createdAt:
						typeof parsed.data.createdAt === "string"
							? parsed.data.createdAt
							: undefined,
				})
				return jsonResponse(req, { ok: true, dispute }, 201)
			}

			// GET & POST /api/projects/:pid/report.pdf
			const pdfMatch = pathname.match(/^\/api\/projects\/(\d+)\/report\.pdf$/)
			if ((req.method === "GET" || req.method === "POST") && pdfMatch) {
				const pid = parseIntParam(pdfMatch[1])
				if (pid === null) return jsonResponse(req, { error: "Invalid pid" }, 400)

				const bundle = db.getBundle(pid)

				const financial: FinancialSummaryInput = {
					version: parseOptionalNumber(url.searchParams.get("version")),
					budgetUsdc: parseOptionalNumber(url.searchParams.get("budget")),
					fundedUsdc: parseOptionalNumber(url.searchParams.get("funded")),
					coveragePct: parseOptionalNumber(url.searchParams.get("coverage")),
					vaultBalanceUsdc: parseOptionalNumber(url.searchParams.get("vaultBalance")),
					contractId: url.searchParams.get("contractId") || undefined,
					muxedW: url.searchParams.get("muxedW") || undefined,
					network: url.searchParams.get("network") || "Testnet",
				}

				let dashboard: OnChainDashboardSnapshot | undefined
				let projectSnapshot: OnChainProjectSnapshot | undefined
				let amendmentSnapshots: OnChainAmendmentSnapshot[] | undefined
				let muxedW = financial.muxedW
				let contractId = financial.contractId

				if (req.method === "POST") {
					const parsed = await readJsonBody<{
						dashboard?: OnChainDashboardSnapshot
						project?: OnChainProjectSnapshot
						amendments?: OnChainAmendmentSnapshot[]
						muxedW?: string
						contractId?: string
					}>(req, true)
					if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)

					dashboard = parsed.data.dashboard
					projectSnapshot = parsed.data.project
					amendmentSnapshots = parsed.data.amendments
					if (typeof parsed.data.muxedW === "string" && parsed.data.muxedW) {
						muxedW = parsed.data.muxedW
					}
					if (typeof parsed.data.contractId === "string" && parsed.data.contractId) {
						contractId = parsed.data.contractId
					}
				}

				const pdfBytes = generateProjectReportPdf({
					pid,
					bundle,
					financial,
					dashboard,
					projectSnapshot,
					amendmentSnapshots,
					muxedW,
					contractId,
					network: financial.network,
				})
				return pdfResponse(req, pid, pdfBytes)
			}

			return jsonResponse(req, { error: "Not found" }, 404)
		},
	}
}

if (import.meta.main) {
	const db = createDb()
	const app = createApp(db)
	const port = Number(process.env.PORT || 3001)
	const server = Bun.serve({
		port,
		fetch: app.fetch,
	})
	console.log(
		`[adenda-api] listening on http://localhost:${server.port} (sqlite projects: ${db.countProjects()})`,
	)
}
