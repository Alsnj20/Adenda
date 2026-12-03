import type { SQL } from "bun"
import { appOrigin, auth as defaultAuth } from "./auth"
import { createBellHandler } from "./bell"
import { sha256Hex } from "./lib/hash"
import { corsHeaders, isDisputeAction, jsonResponse, readJsonBody } from "./legacy-http"
import { insertDispute, listBellDeposits } from "./db/repo-disputes"
import { upsertAmendment, upsertNode } from "./db/repo-nodes"
import { getBundle, upsertProject } from "./db/repo-projects"
import { bellConfig, bellRead } from "./bell-indexer"
import { contractId, getRoom, handleRoom, integerId, type Role, type Room } from "./room-routes"
import { handleReportPdf } from "./legacy-report"
import { confirmedNodeEvent, fetchOnChainSnapshot } from "./services/chain"
import { handleWallet, isUuid, type Identity, uuidPattern } from "./wallet-routes"

const str = (value: unknown) => typeof value === "string" ? value.trim() : ""
const roomRoute = new RegExp(`^/api/rooms/(${uuidPattern})(?:/(.*))?$`, "i")
const approvalRoute = new RegExp(`^/api/admin/business-accounts(?:/(${uuidPattern}))?$`, "i")

async function acceptInvitation(sql: SQL, req: Request, user: Identity, token: string) {
	const result = await sql.begin(async (tx) => {
		const [draft] = await tx`SELECT project_id FROM project_invitations WHERE token_hash = ${sha256Hex(token)} AND email = ${user.email}`
		if (!draft) return null
		const [project] = await tx`SELECT status FROM projects WHERE project_id = ${draft.project_id} FOR UPDATE`
		const [invitation] = await tx`
			SELECT invitation_id, project_id, role, accepted_at FROM project_invitations
			WHERE token_hash = ${sha256Hex(token)} AND email = ${user.email}
				AND revoked_at IS NULL AND expires_at > now() FOR UPDATE`
		if (!invitation) return null
		const { project_id: projectId, role } = invitation
		const [existing] = await tx`SELECT role, status FROM project_memberships WHERE project_id = ${projectId} AND user_id = ${user.userId}`
		if (invitation.accepted_at) return existing?.status === "active" && existing.role === role ? projectId : null
		if (project?.status !== "draft" || (existing && (existing.role !== role || existing.status !== "active"))) return false
		if (role !== "provider") {
			const [occupant] = await tx`SELECT user_id FROM project_memberships
				WHERE project_id = ${projectId} AND role = ${role} AND status = 'active' AND user_id <> ${user.userId}`
			if (occupant) return false
		}
		await tx`INSERT INTO project_memberships (project_id, user_id, role)
			VALUES (${projectId}, ${user.userId}, ${role}) ON CONFLICT (project_id, user_id) DO NOTHING`
		if (role === "arbiter") await tx`UPDATE projects SET arbiter_user_id = ${user.userId} WHERE project_id = ${projectId}`
		await tx`UPDATE project_invitations SET accepted_at = now() WHERE invitation_id = ${invitation.invitation_id}`
		await tx`INSERT INTO project_audit_events (project_id, actor_user_id, event_type)
			VALUES (${projectId}, ${user.userId}, 'invitation_accepted')`
		return projectId
	})
	if (result === false) return jsonResponse(req, { error: "This role is unavailable" }, 409)
	return result ? jsonResponse(req, { projectId: result }) : jsonResponse(req, { error: "Invitation expired or invalid" }, 410)
}

async function roomActions(
	sql: SQL, req: Request, room: Room, path: string, user: Identity, input: Record<string, unknown>,
) {
	const { chain_project_id: pid, contract_id: contract, role } = room
	if (!pid || !contract) return
	const full = role === "business" || role === "client"
	const numericPid = Number(pid)
	if (req.method === "GET" && path === "bundle") {
		const bundle = await getBundle(sql, Number(room.metadata_pid), numericPid)
		if (full) return jsonResponse(req, bundle)
		if (role !== "provider") return jsonResponse(req, { error: "Room member access is restricted" }, 403)
		const view = await handleRoom(sql, req, "", room, user, {})
		const { deliverables } = await view!.json() as { deliverables: { id: string; description?: string }[] }
		const own = new Set(deliverables.filter((node) => node.description !== undefined).map((node) => node.id))
		return jsonResponse(req, { ...bundle, nodes: bundle.nodes.filter((node) => own.has(String(node.nid))),
			amendments: [], disputes: bundle.disputes.filter((log) => own.has(String(log.nid))) })
	}
	if (path === "report.pdf" && (req.method === "GET" || req.method === "POST")) {
		if (!full) return jsonResponse(req, { error: "Client or business role required" }, 403)
		return handleReportPdf(sql, req, numericPid, contract, Number(room.metadata_pid))
	}
	if (path === "deposits") {
		if (!full) return jsonResponse(req, { error: "Client or business role required" }, 403)
		if (req.method !== "GET") return jsonResponse(req, { error: "Deposits are recorded by the Stellar indexer" }, 405)
		return jsonResponse(req, { deposits: await listBellDeposits(sql, numericPid, contract) })
	}

	const dispute = path.match(/^nodes\/(\d+)\/disputes$/)
	if (dispute && req.method === "POST") {
		const [, nid] = dispute
		const action = input.action
		const note = str(input.note)
		const evidenceUri = str(input.evidenceUri)
		const txHash = str(input.txHash).toLowerCase()
		if (!integerId(nid) || !isDisputeAction(action) || !note || note.length > 5000 || evidenceUri.length > 2048 || !/^[0-9a-f]{64}$/.test(txHash)) {
			return jsonResponse(req, { error: "Action, note and confirmed transaction hash are required" }, 400)
		}
		const roles: Record<typeof action, Role[]> = { deliver: ["provider", "business"], dispute: ["client"], resolve: ["arbiter"] }
		if (!role || !roles[action].includes(role)) return jsonResponse(req, { error: "Role cannot perform this action" }, 403)
		const snapshot = await fetchOnChainSnapshot(pid, contract)
		if (!snapshot?.project || !snapshot.dashboard?.nodes) return jsonResponse(req, { error: "Stellar state unavailable" }, 503)
		const node = snapshot.dashboard.nodes.find((entry) => String(entry.id) === nid)
		if (!node) return jsonResponse(req, { error: "Deliverable not found" }, 404)
		const actor = action === "deliver" ? node.payee : action === "dispute" ? snapshot.project.funder : snapshot.project.arbiter
		if (!actor || !user.wallets.includes(actor)) return jsonResponse(req, { error: "A linked wallet for this Stellar role is required" }, 403)
		const eventType = { deliver: "delivery_submitted", dispute: "node_disputed", resolve: "dispute_resolved" }[action]
		let event: Record<string, unknown> | null
		try { event = await confirmedNodeEvent(txHash, contract, pid, nid, eventType) }
		catch { return jsonResponse(req, { error: "Stellar transaction unavailable" }, 503) }
		if (!event) return jsonResponse(req, { error: "No matching Stellar event in this transaction" }, 409)
		const metadataPid = Number(room.metadata_pid)
		const evidenceHash = sha256Hex({ pid: numericPid, nid: Number(nid), actor, action, note, evidenceUri })
		if (action !== "resolve" && (!(event.evidence_hash instanceof Uint8Array) ||
			Buffer.from(event.evidence_hash).toString("hex") !== evidenceHash)) {
			return jsonResponse(req, { error: "Evidence does not match the confirmed Stellar event" }, 409)
		}
		await upsertNodeIfMissing(sql, metadataPid, Number(nid))
		const logged = await insertDispute(sql, { pid: metadataPid, nid: Number(nid), actor, action, note, evidenceUri, stellarTxHash: txHash })
		return jsonResponse(req, { ok: true, dispute: { ...logged, pid: numericPid } }, 201)
	}

	const meta = path.match(/^(meta|nodes\/(\d+)|amendments\/(\d+))$/)
	if (meta && req.method === "PUT") {
		if (role !== "business") return jsonResponse(req, { error: "Business role required" }, 403)
		const snapshot = await fetchOnChainSnapshot(pid, contract)
		if (!snapshot?.project || !snapshot.dashboard?.nodes) return jsonResponse(req, { error: "Stellar state unavailable" }, 503)
		if (!snapshot.project.admin || !user.wallets.includes(snapshot.project.admin) || room.status !== "active") {
			return jsonResponse(req, { error: "An active room and linked Stellar project admin are required" }, 403)
		}
		if (path === "meta") {
			const { name } = room
			const client = str(input.client)
			if (!client) return jsonResponse(req, { error: "Client name is required" }, 400)
			const project = await upsertProject(sql, { pid: Number(room.metadata_pid), name, client, description: str(input.description), metaHash: snapshot.project.meta_hash })
			return jsonResponse(req, { ok: true, project: { ...project, pid: numericPid } })
		}
		const title = str(input.title)
		const [, , nid, aid] = meta
		if (!title) return jsonResponse(req, { error: "Title is required" }, 400)
		if (integerId(nid) && snapshot.dashboard.nodes.some((node) => String(node.id) === nid)) {
			const node = await upsertNode(sql, { pid: Number(room.metadata_pid), nid: Number(nid), title, description: str(input.description) })
			return jsonResponse(req, { ok: true, node: { ...node, pid: numericPid } })
		}
		if (integerId(aid) && Number(aid) <= Number(snapshot.project.amendment_count ?? 0)) {
			const amendment = await upsertAmendment(sql, { pid: Number(room.metadata_pid), aid: Number(aid), title, rationale: str(input.rationale) })
			return jsonResponse(req, { ok: true, amendment: { ...amendment, pid: numericPid } })
		}
		return jsonResponse(req, { error: "Stellar record not found" }, 404)
	}
}

async function isPlatformOperator(user: Identity, roomContract?: string | null) {
	const config = bellConfig()
	if (!config || (roomContract && roomContract !== config.contractId)) return false
	try {
		const { platform_admin: admin } = await bellRead(config, "get_config") as { platform_admin: string }
		return user.wallets.includes(admin)
	} catch {
		return false
	}
}

async function upsertNodeIfMissing(sql: SQL, pid: number, nid: number) {
	await sql`INSERT INTO nodes_meta (pid, nid, title, meta_hash)
		VALUES (${pid}, ${nid}, ${`Entregable #${nid}`}, ${sha256Hex({ pid, nid })}) ON CONFLICT (pid, nid) DO NOTHING`
}

export function createApp(sql: SQL, auth: typeof defaultAuth = defaultAuth) {
	const bell = createBellHandler(sql)
	return {
		async fetch(req: Request): Promise<Response> {
			const url = new URL(req.url)
			const path = url.pathname.replace(/\/+$/, "") || "/"
			const respond = (body: unknown, status = 200) => jsonResponse(req, body, status)
			if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) })
			const origin = req.headers.get("origin")
			if (origin && origin !== appOrigin && origin !== new URL(process.env.AUTH_BASE_URL || appOrigin).origin && req.method !== "GET") {
				return respond({ error: "Untrusted origin" }, 403)
			}
			if (path.startsWith("/api/auth/")) return auth.handler(req)
			if (req.method === "GET" && path === "/api/health") {
				await sql`SELECT 1`
				return respond({ ok: true, db: "postgres" })
			}
			if (req.method === "GET" && path === "/api/invitations/preview") {
				const token = url.searchParams.get("token") ?? ""
				const [invite] = await sql`SELECT email FROM project_invitations WHERE token_hash = ${sha256Hex(token)}
					AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()`
				return invite ? respond(invite) : respond({ error: "Invitation expired or invalid" }, 410)
			}
			const session = await auth.api.getSession({ headers: req.headers })
			if (!session?.user.emailVerified) return respond({ error: "Verified session required" }, 401)
			const email = session.user.email.toLowerCase()
			const [account] = await sql`
				INSERT INTO app_users (auth_user_id, email, display_name)
				VALUES (${session.user.id}, ${email}, ${session.user.name || ""})
				ON CONFLICT (auth_user_id) DO UPDATE SET email = EXCLUDED.email
				RETURNING user_id`
			const keys = await sql`SELECT public_key FROM wallet_links WHERE user_id = ${account.user_id} AND network = 'testnet' ORDER BY public_key`
			const user: Identity = { userId: account.user_id, email, sessionId: session.session.id, wallets: keys.map((key) => key.public_key) }
			if (path.startsWith("/api/wallets/")) {
				return await handleWallet(sql, req, path, user) ?? respond({ error: "Not found" }, 404)
			}
			let input: Record<string, unknown> = {}
			if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH") {
				const parsed = await readJsonBody(req.clone(), true)
				if (!parsed.ok) return respond({ error: parsed.error }, 400)
				input = parsed.data
			}
			if (path === "/api/projects" && req.method === "GET") {
				const projects = await sql`
					SELECT p.project_id, p.name, p.chain_project_id::text, p.contract_id, p.status, p.created_at, m.role
					FROM projects p JOIN project_memberships m USING (project_id)
					WHERE m.user_id = ${user.userId} AND m.status = 'active' ORDER BY p.created_at DESC`
				return respond({ projects })
			}
			if (path === "/api/admin/bell/rooms" && req.method === "GET") {
				const config = bellConfig()
				if (!config) return respond({ error: "Bell is not configured" }, 503)
				if (!await isPlatformOperator(user)) return respond({ error: "Platform operator wallet required" }, 403)
				const projects = await sql`SELECT project_id, name, status, chain_project_id::text AS chain_project_id
					FROM projects WHERE chain_network = 'testnet' AND contract_id = ${config.contractId} AND status = 'active'
					ORDER BY created_at DESC`
				return respond({ projects })
			}
			if (path === "/api/rooms" && req.method === "POST") {
				const name = str(input.name)
				if (!name || name.length > 200) return respond({ error: "Project name is required" }, 400)
				const projectId = await sql.begin(async (tx) => {
					const [business] = await tx`SELECT status FROM business_accounts WHERE user_id = ${user.userId} FOR UPDATE`
					if (business?.status !== "approved") return null
					const [project] = await tx`INSERT INTO projects (name, business_user_id) VALUES (${name}, ${user.userId}) RETURNING project_id`
					const id = project.project_id
					await tx`INSERT INTO project_memberships (project_id, user_id, role) VALUES (${id}, ${user.userId}, 'business')`
					await tx`INSERT INTO project_audit_events (project_id, actor_user_id, event_type) VALUES (${id}, ${user.userId}, 'room_created')`
					return id
				})
				return projectId ? respond({ projectId }, 201) : respond({ error: "Business account approval required" }, 403)
			}
			if (path === "/api/business-applications" && req.method === "POST") {
				await sql`INSERT INTO business_accounts (user_id) VALUES (${user.userId}) ON CONFLICT (user_id) DO NOTHING`
				const [application] = await sql`SELECT status FROM business_accounts WHERE user_id = ${user.userId}`
				return respond({ userId: user.userId, status: application.status }, 202)
			}
			const approval = path.match(approvalRoute)
			if (approval) {
				const operator = (process.env.PLATFORM_ADMIN_EMAILS || "").split(",").map((value) => value.trim().toLowerCase())
				if (!operator.includes(email)) return respond({ error: "Platform admin required" }, 403)
				if (req.method === "GET" && !approval[1]) {
					const accounts = await sql`SELECT user_id AS "userId", u.email, u.display_name AS "displayName", b.status
						FROM business_accounts b JOIN app_users u USING (user_id) ORDER BY b.created_at DESC`
					return respond({ accounts })
				}
				if (req.method === "PATCH" && isUuid(approval[1])) {
					const { status } = input
					if (status !== "approved" && status !== "rejected") return respond({ error: "Invalid status" }, 400)
					const [updated] = await sql`UPDATE business_accounts SET status = ${status}, reviewed_by = ${session.user.id},
						reviewed_at = now() WHERE user_id = ${approval[1]} RETURNING user_id`
					return updated ? respond({ status }) : respond({ error: "Application not found" }, 404)
				}
			}
			if (path === "/api/invitations/accept" && req.method === "POST") return acceptInvitation(sql, req, user, str(input.token))

			const legacy = path.match(/^\/api\/projects\/(\d+)\/(.+)$/)
			const match = path.match(roomRoute) ?? legacy
			if (match) {
				const [, id, part = ""] = match
				if (legacy && !integerId(id)) return respond({ error: "Invalid Stellar project ID" }, 400)
				const room = await getRoom(sql, user, id, Boolean(legacy))
				if (!room || (room.contract_id && room.contract_id !== contractId())) return respond({ error: "Room not found" }, 404)
				if (!room.role && room.status === "active" && await isPlatformOperator(user, room.contract_id)) room.role = "operator"
				if (part === "bell" || part.startsWith("bell/")) return await bell(req, part, room, user) ?? respond({ error: "Not found" }, 404)
				if (!room.role) return respond({ error: "Active room membership required" }, 403)
				return await roomActions(sql, req, room, part, user, input)
					?? await handleRoom(sql, req, part, room, user, input)
					?? respond({ error: "Not found" }, 404)
			}
			return respond({ error: "Not found" }, 404)
		},
	}
}
