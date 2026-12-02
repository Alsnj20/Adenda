import type { SQL } from "bun"
import {
	corsHeaders,
	isDepositStatus,
	isDisputeAction,
	jsonResponse,
	parseIntParam,
	readJsonBody,
} from "./http"
import { insertDispute, listBellDeposits, upsertBellDeposit } from "./repo-disputes"
import { upsertAmendment, upsertNode } from "./repo-nodes"
import { countProjects, getBundle, listProjects, upsertProject } from "./repo-projects"
import { handleReportPdf } from "./route-report"

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "")

export function createApp(sql: SQL) {
	return {
		async fetch(req: Request): Promise<Response> {
			if (req.method === "OPTIONS") {
				return new Response(null, { status: 204, headers: corsHeaders(req) })
			}
			const url = new URL(req.url)
			const pathname = url.pathname.replace(/\/+$/, "") || "/"

			if (req.method === "GET" && pathname === "/api/health") {
				return jsonResponse(req, { ok: true, db: "postgres", projects: await countProjects(sql) })
			}
			if (req.method === "GET" && pathname === "/api/projects") {
				return jsonResponse(req, { projects: await listProjects(sql) })
			}

			const bundleMatch = pathname.match(/^\/api\/projects\/(\d+)\/bundle$/)
			if (req.method === "GET" && bundleMatch) {
				const pid = parseIntParam(bundleMatch[1])
				return pid === null ? jsonResponse(req, { error: "Invalid pid" }, 400) : jsonResponse(req, await getBundle(sql, pid))
			}

			const metaMatch = pathname.match(/^\/api\/projects\/(\d+)\/meta$/)
			if (req.method === "PUT" && metaMatch) {
				const pid = parseIntParam(metaMatch[1])
				if (pid === null) return jsonResponse(req, { error: "Invalid pid" }, 400)
				const parsed = await readJsonBody(req)
				if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)
				const name = str(parsed.data.name)
				const client = str(parsed.data.client)
				if (!name || !client) return jsonResponse(req, { error: "Fields 'name' and 'client' are required" }, 400)
				const description = typeof parsed.data.description === "string" ? parsed.data.description : ""
				return jsonResponse(req, { ok: true, project: await upsertProject(sql, { pid, name, client, description }) })
			}

			const nodeMatch = pathname.match(/^\/api\/projects\/(\d+)\/nodes\/(\d+)$/)
			if (req.method === "PUT" && nodeMatch) {
				const pid = parseIntParam(nodeMatch[1])
				const nid = parseIntParam(nodeMatch[2])
				if (pid === null || nid === null) return jsonResponse(req, { error: "Invalid pid or nid" }, 400)
				const parsed = await readJsonBody(req)
				if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)
				const title = str(parsed.data.title)
				if (!title) return jsonResponse(req, { error: "Field 'title' is required" }, 400)
				const evidenceURIs = Array.isArray(parsed.data.evidenceURIs)
					? parsed.data.evidenceURIs.filter((u): u is string => typeof u === "string")
					: []
				const description = typeof parsed.data.description === "string" ? parsed.data.description : ""
				return jsonResponse(req, { ok: true, node: await upsertNode(sql, { pid, nid, title, description, evidenceURIs }) })
			}

			const amendMatch = pathname.match(/^\/api\/projects\/(\d+)\/amendments\/(\d+)$/)
			if (req.method === "PUT" && amendMatch) {
				const pid = parseIntParam(amendMatch[1])
				const aid = parseIntParam(amendMatch[2])
				if (pid === null || aid === null) return jsonResponse(req, { error: "Invalid pid or aid" }, 400)
				const parsed = await readJsonBody(req)
				if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)
				const title = str(parsed.data.title)
				if (!title) return jsonResponse(req, { error: "Field 'title' is required" }, 400)
				const rationale = typeof parsed.data.rationale === "string" ? parsed.data.rationale : ""
				return jsonResponse(req, { ok: true, amendment: await upsertAmendment(sql, { pid, aid, title, rationale }) })
			}

			const disputeMatch = pathname.match(/^\/api\/projects\/(\d+)\/nodes\/(\d+)\/disputes$/)
			if (req.method === "POST" && disputeMatch) {
				const pid = parseIntParam(disputeMatch[1])
				const nid = parseIntParam(disputeMatch[2])
				if (pid === null || nid === null) return jsonResponse(req, { error: "Invalid pid or nid" }, 400)
				const parsed = await readJsonBody(req)
				if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)
				const actor = str(parsed.data.actor)
				const note = str(parsed.data.note)
				if (!actor || !note) return jsonResponse(req, { error: "Fields 'actor' and 'note' are required" }, 400)
				if (!isDisputeAction(parsed.data.action)) {
					return jsonResponse(req, { error: "Field 'action' must be one of: deliver, dispute, resolve" }, 400)
				}
				const dispute = await insertDispute(sql, {
					pid,
					nid,
					actor,
					action: parsed.data.action,
					note,
					evidenceUri: str(parsed.data.evidenceUri),
				})
				return jsonResponse(req, { ok: true, dispute }, 201)
			}

			const depositsMatch = pathname.match(/^\/api\/projects\/(\d+)\/deposits$/)
			if (depositsMatch) {
				const pid = parseIntParam(depositsMatch[1])
				if (pid === null) return jsonResponse(req, { error: "Invalid pid" }, 400)
				if (req.method === "GET") return jsonResponse(req, { deposits: await listBellDeposits(sql, pid) })
				if (req.method === "POST") {
					const parsed = await readJsonBody(req)
					if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)
					const txHash = str(parsed.data.txHash)
					const muxId = str(parsed.data.muxId)
					const sender = str(parsed.data.sender)
					const ledger = Number(parsed.data.ledger)
					const aid = Number(parsed.data.aid ?? 0)
					const amountStroops = String(parsed.data.amountStroops ?? "").trim()
					if (!txHash || !muxId || !sender || !Number.isSafeInteger(ledger) || !/^\d+$/.test(amountStroops) || amountStroops === "0") {
						return jsonResponse(req, { error: "Invalid bell deposit payload" }, 400)
					}
					const status = isDepositStatus(parsed.data.status) ? parsed.data.status : "detected"
					const deposit = await upsertBellDeposit(sql, { txHash, ledger, pid, aid, muxId, sender, amountStroops, status })
					return jsonResponse(req, { ok: true, deposit }, 201)
				}
			}

			const pdfMatch = pathname.match(/^\/api\/projects\/(\d+)\/report\.pdf$/)
			if ((req.method === "GET" || req.method === "POST") && pdfMatch) {
				const pid = parseIntParam(pdfMatch[1])
				if (pid === null) return jsonResponse(req, { error: "Invalid pid" }, 400)
				return handleReportPdf(sql, req, url, pid)
			}

			return jsonResponse(req, { error: "Not found" }, 404)
		},
	}
}
