import type { SQL } from "bun"
import { createHash, randomBytes } from "node:crypto"
import { auth as defaultAuth, sendMail } from "./auth"
import {
	corsHeaders,
	isDisputeAction,
	jsonResponse,
	parseIntParam,
	readJsonBody,
} from "./http"
import { insertDispute, listBellDeposits } from "./repo-disputes"
import { upsertAmendment, upsertNode } from "./repo-nodes"
import { countProjects, getBundle, upsertProject } from "./repo-projects"
import { handleReportPdf } from "./route-report"

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "")

type AuthService = typeof defaultAuth

export function createApp(sql: SQL, auth: AuthService = defaultAuth) {
	return {
		async fetch(req: Request): Promise<Response> {
			if (req.method === "OPTIONS") {
				return new Response(null, { status: 204, headers: corsHeaders(req) })
			}
			const url = new URL(req.url)
			const pathname = url.pathname.replace(/\/+$/, "") || "/"
			if (pathname.startsWith("/api/auth/")) return auth.handler(req)

			if (req.method === "GET" && pathname === "/api/health") {
				return jsonResponse(req, { ok: true, db: "postgres", projects: await countProjects(sql) })
			}
			if (req.method === "GET" && pathname === "/api/projects") {
				const session = await auth.api.getSession({ headers: req.headers })
				if (!session) return jsonResponse(req, { error: "Authentication required" }, 401)
				const projects = await sql`
					SELECT p.project_id, p.chain_project_id, p.status, p.created_at
					FROM projects p JOIN project_memberships m USING (project_id)
					JOIN app_users u USING (user_id)
					WHERE u.auth_user_id = ${session.user.id} AND m.status = 'active'
					ORDER BY p.created_at DESC`
				return jsonResponse(req, { projects })
			}

			if (req.method === "POST" && pathname === "/api/rooms") {
				const session = await auth.api.getSession({ headers: req.headers })
				if (!session) return jsonResponse(req, { error: "Authentication required" }, 401)
				const parsed = await readJsonBody(req)
				if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)
				const name = str(parsed.data.name)
				const email = str(session.user.email).toLowerCase()
				if (!name || !email) return jsonResponse(req, { error: "A project name and verified email are required" }, 400)
				const approved = await sql`SELECT 1 FROM app_users u JOIN business_accounts b USING (user_id) WHERE u.auth_user_id = ${session.user.id} AND b.status = 'approved'`
				if (!approved[0]) return jsonResponse(req, { error: "Business account approval required" }, 403)
				const created = await sql.begin(async (tx) => {
					const users = await tx`INSERT INTO app_users (auth_user_id, email, display_name) VALUES (${session.user.id}, ${email}, ${session.user.name || ""}) ON CONFLICT (auth_user_id) DO UPDATE SET email = EXCLUDED.email RETURNING user_id`
					const userId = users[0].user_id
					const projects = await tx`INSERT INTO projects (name, business_user_id) VALUES (${name}, ${userId}) RETURNING project_id`
					const projectId = projects[0].project_id
					await tx`INSERT INTO project_memberships (project_id, user_id, role) VALUES (${projectId}, ${userId}, 'business')`
					await tx`INSERT INTO project_audit_events (project_id, actor_user_id, event_type) VALUES (${projectId}, ${userId}, 'room_created')`
					return projectId
				})
				return jsonResponse(req, { projectId: created }, 201)
			}

			if (req.method === "POST" && pathname === "/api/business-applications") {
				const session = await auth.api.getSession({ headers: req.headers })
				if (!session) return jsonResponse(req, { error: "Authentication required" }, 401)
				const email = str(session.user.email).toLowerCase()
				const users = await sql`INSERT INTO app_users (auth_user_id, email, display_name) VALUES (${session.user.id}, ${email}, ${session.user.name || ""}) ON CONFLICT (auth_user_id) DO UPDATE SET email = EXCLUDED.email RETURNING user_id`
				await sql`INSERT INTO business_accounts (user_id) VALUES (${users[0].user_id}) ON CONFLICT (user_id) DO NOTHING`
				return jsonResponse(req, { status: "pending" }, 202)
			}

			const approvalMatch = pathname.match(/^\/api\/admin\/business-accounts\/([0-9a-f-]+)$/i)
			if (approvalMatch && req.method === "PATCH") {
				const session = await auth.api.getSession({ headers: req.headers })
				const admins = (process.env.PLATFORM_ADMIN_EMAILS || "").split(",").map((email) => email.trim().toLowerCase())
				if (!session || !admins.includes(String(session.user.email).toLowerCase())) return jsonResponse(req, { error: "Platform admin required" }, 403)
				const parsed = await readJsonBody(req)
				const status = parsed.ok ? parsed.data.status : ""
				if (status !== "approved" && status !== "rejected") return jsonResponse(req, { error: "Status must be approved or rejected" }, 400)
				const updated = await sql`UPDATE business_accounts SET status = ${status}, reviewed_by = ${session.user.id}, reviewed_at = now() WHERE user_id = ${approvalMatch[1]} RETURNING user_id`
				return updated[0] ? jsonResponse(req, { status }) : jsonResponse(req, { error: "Application not found" }, 404)
			}

			const scopeMatch = pathname.match(/^\/api\/rooms\/([0-9a-f-]+)\/scope$/i)
			if (scopeMatch && req.method === "POST") {
				const session = await auth.api.getSession({ headers: req.headers })
				if (!session) return jsonResponse(req, { error: "Authentication required" }, 401)
				const parsed = await readJsonBody(req)
				if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)
				const actor = await sql`SELECT u.user_id FROM app_users u JOIN project_memberships m USING (user_id) WHERE u.auth_user_id = ${session.user.id} AND m.project_id = ${scopeMatch[1]} AND m.role = 'business' AND m.status = 'active'`
				if (!actor[0]) return jsonResponse(req, { error: "Business membership required" }, 403)
				const scope = parsed.data.scope
				if (!scope || typeof scope !== "object" || Array.isArray(scope)) return jsonResponse(req, { error: "Scope must be an object" }, 400)
				const { sha256Hex } = await import("./hash")
				const hash = sha256Hex(scope)
				const revision = await sql.begin(async (tx) => {
					await tx`SELECT project_id FROM projects WHERE project_id = ${scopeMatch[1]} FOR UPDATE`
					const rows = await tx`SELECT COALESCE(MAX(revision), 0) + 1 AS revision FROM project_scope_revisions WHERE project_id = ${scopeMatch[1]}`
					const next = Number(rows[0].revision)
					await tx`INSERT INTO project_scope_revisions (project_id, revision, scope_hash, scope, created_by) VALUES (${scopeMatch[1]}, ${next}, ${hash}, ${JSON.stringify(scope)}::jsonb, ${actor[0].user_id})`
					await tx`INSERT INTO project_audit_events (project_id, actor_user_id, event_type, details) VALUES (${scopeMatch[1]}, ${actor[0].user_id}, 'scope_created', ${JSON.stringify({ revision: next, hash })}::jsonb)`
					return next
				})
				return jsonResponse(req, { revision, hash }, 201)
			}

			const acceptScopeMatch = pathname.match(/^\/api\/rooms\/([0-9a-f-]+)\/scope\/accept$/i)
			if (acceptScopeMatch && req.method === "POST") {
				const session = await auth.api.getSession({ headers: req.headers })
				if (!session) return jsonResponse(req, { error: "Authentication required" }, 401)
				const parsed = await readJsonBody(req)
				if (!parsed.ok || !Number.isInteger(parsed.data.revision)) return jsonResponse(req, { error: "Valid revision required" }, 400)
				const clients = await sql`SELECT u.user_id FROM app_users u JOIN project_memberships m USING (user_id) WHERE u.auth_user_id = ${session.user.id} AND m.project_id = ${acceptScopeMatch[1]} AND m.role = 'client' AND m.status = 'active'`
				if (!clients[0]) return jsonResponse(req, { error: "Client membership required" }, 403)
				const result = await sql`UPDATE project_scope_revisions r SET accepted_by = ${clients[0].user_id}, accepted_at = now() WHERE r.project_id = ${acceptScopeMatch[1]} AND r.revision = ${Number(parsed.data.revision)} AND r.accepted_at IS NULL AND r.revision = (SELECT MAX(current.revision) FROM project_scope_revisions current WHERE current.project_id = r.project_id) RETURNING r.scope_hash`
				if (!result[0]) return jsonResponse(req, { error: "Scope revision unavailable" }, 409)
				return jsonResponse(req, { accepted: true, hash: result[0].scope_hash })
			}

			const inviteMatch = pathname.match(/^\/api\/rooms\/([0-9a-f-]+)\/invitations$/i)
			if (inviteMatch && req.method === "POST") {
				const session = await auth.api.getSession({ headers: req.headers })
				if (!session) return jsonResponse(req, { error: "Authentication required" }, 401)
				const parsed = await readJsonBody(req)
				if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)
				const email = str(parsed.data.email).toLowerCase()
				const role = parsed.data.role
				if (!email || !["client", "provider", "arbiter"].includes(String(role))) return jsonResponse(req, { error: "Valid email and role are required" }, 400)
				const actor = await sql`SELECT u.user_id FROM app_users u JOIN project_memberships m USING (user_id) WHERE u.auth_user_id = ${session.user.id} AND m.project_id = ${inviteMatch[1]} AND m.role = 'business' AND m.status = 'active'`
				if (!actor[0]) return jsonResponse(req, { error: "Business membership required" }, 403)
				const token = randomBytes(32).toString("base64url")
				const tokenHash = createHash("sha256").update(token).digest("hex")
				const invite = await sql`INSERT INTO project_invitations (project_id, email, role, token_hash, expires_at) VALUES (${inviteMatch[1]}, ${email}, ${String(role)}, ${tokenHash}, now() + interval '7 days') ON CONFLICT (project_id, email, role) DO UPDATE SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at, accepted_at = NULL, revoked_at = NULL RETURNING invitation_id`
				const inviteUrl = `${process.env.APP_BASE_URL || "http://localhost:5173"}/invite?token=${encodeURIComponent(token)}`
				await sendMail(email, "You have been invited to an Adenda project", `You were invited as ${String(role)}. Open this link to sign in and join the project: ${inviteUrl}`)
				await sql`INSERT INTO project_audit_events (project_id, actor_user_id, event_type, details) VALUES (${inviteMatch[1]}, ${actor[0].user_id}, 'invitation_created', ${JSON.stringify({ email, role })}::jsonb)`
				return jsonResponse(req, { invitationId: invite[0].invitation_id, expiresInDays: 7 }, 201)
			}

			if (req.method === "POST" && pathname === "/api/invitations/accept") {
				const session = await auth.api.getSession({ headers: req.headers })
				if (!session) return jsonResponse(req, { error: "Authentication required" }, 401)
				const parsed = await readJsonBody(req)
				if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)
				const token = str(parsed.data.token)
				const tokenHash = createHash("sha256").update(token).digest("hex")
				const result = await sql.begin(async (tx) => {
					const invitations = await tx`SELECT * FROM project_invitations WHERE token_hash = ${tokenHash} AND lower(email) = lower(${session.user.email}) AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now() FOR UPDATE`
					const invitation = invitations[0]
					if (!invitation) return null
					const users = await tx`INSERT INTO app_users (auth_user_id, email, display_name) VALUES (${session.user.id}, ${String(session.user.email).toLowerCase()}, ${session.user.name || ""}) ON CONFLICT (auth_user_id) DO UPDATE SET email = EXCLUDED.email RETURNING user_id`
					await tx`INSERT INTO project_memberships (project_id, user_id, role) VALUES (${invitation.project_id}, ${users[0].user_id}, ${invitation.role}) ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role, status = 'active'`
					if (invitation.role === "arbiter") await tx`UPDATE projects SET arbiter_user_id = ${users[0].user_id} WHERE project_id = ${invitation.project_id}`
					await tx`UPDATE project_invitations SET accepted_at = now() WHERE invitation_id = ${invitation.invitation_id}`
					await tx`INSERT INTO project_audit_events (project_id, actor_user_id, event_type, details) VALUES (${invitation.project_id}, ${users[0].user_id}, 'invitation_accepted', ${JSON.stringify({ role: invitation.role })}::jsonb)`
					return invitation.project_id
				})
				return result ? jsonResponse(req, { projectId: result }) : jsonResponse(req, { error: "Invitation expired or invalid" }, 410)
			}

			const projectMatch = pathname.match(/^\/api\/projects\/(\d+)\//)
			let member: { role: string; user_id: string } | undefined
			if (projectMatch) {
				const session = await auth.api.getSession({ headers: req.headers })
				if (!session) return jsonResponse(req, { error: "Authentication required" }, 401)
				const rows = await sql`
					SELECT m.role, u.user_id FROM project_memberships m
					JOIN app_users u USING (user_id) JOIN projects p USING (project_id)
					WHERE u.auth_user_id = ${session.user.id} AND p.chain_project_id = ${projectMatch[1]}
					AND m.status = 'active'`
				member = rows[0] as typeof member
				if (!member) return jsonResponse(req, { error: "Active project membership required" }, 403)
			}

			const bundleMatch = pathname.match(/^\/api\/projects\/(\d+)\/bundle$/)
			if (req.method === "GET" && bundleMatch) {
				const pid = parseIntParam(bundleMatch[1])
				if (pid === null) return jsonResponse(req, { error: "Invalid pid" }, 400)
				const bundle = await getBundle(sql, pid)
				if (member?.role !== "provider") return jsonResponse(req, bundle)
				const assigned = await sql`SELECT d.chain_node_id FROM project_deliverables d JOIN projects p USING (project_id) WHERE p.chain_project_id = ${pid} AND d.provider_user_id = ${member.user_id}`
				const ids = new Set(assigned.map((row) => String(row.chain_node_id)))
				return jsonResponse(req, { ...bundle, nodes: bundle.nodes.filter((node) => ids.has(String(node.nid))), amendments: [], disputes: [] })
			}

			const metaMatch = pathname.match(/^\/api\/projects\/(\d+)\/meta$/)
			if (req.method === "PUT" && metaMatch) {
				if (member?.role !== "business") return jsonResponse(req, { error: "Business role required" }, 403)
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
				if (member?.role !== "business") return jsonResponse(req, { error: "Business role required" }, 403)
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
				if (member?.role !== "business") return jsonResponse(req, { error: "Business role required" }, 403)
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
				const actor = member?.user_id ?? ""
				const note = str(parsed.data.note)
				if (!actor || !note) return jsonResponse(req, { error: "A note is required" }, 400)
				if (!isDisputeAction(parsed.data.action)) {
					return jsonResponse(req, { error: "Field 'action' must be one of: deliver, dispute, resolve" }, 400)
				}
				const allowed = (parsed.data.action === "deliver" && member?.role === "provider") || (parsed.data.action === "dispute" && member?.role === "client") || (parsed.data.action === "resolve" && member?.role === "arbiter")
				if (!allowed) return jsonResponse(req, { error: "Role cannot perform this action" }, 403)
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
				if (member?.role === "provider") return jsonResponse(req, { error: "Financial details are private to the client and business" }, 403)
				const pid = parseIntParam(depositsMatch[1])
				if (pid === null) return jsonResponse(req, { error: "Invalid pid" }, 400)
				if (req.method === "GET") return jsonResponse(req, { deposits: await listBellDeposits(sql, pid) })
				return jsonResponse(req, { error: "Deposits are recorded by the Stellar indexer" }, 405)
			}

			const pdfMatch = pathname.match(/^\/api\/projects\/(\d+)\/report\.pdf$/)
			if ((req.method === "GET" || req.method === "POST") && pdfMatch) {
				if (member?.role === "provider") return jsonResponse(req, { error: "Reports are available to the client and business" }, 403)
				const pid = parseIntParam(pdfMatch[1])
				if (pid === null) return jsonResponse(req, { error: "Invalid pid" }, 400)
				return handleReportPdf(sql, req, url, pid)
			}

			return jsonResponse(req, { error: "Not found" }, 404)
		},
	}
}
