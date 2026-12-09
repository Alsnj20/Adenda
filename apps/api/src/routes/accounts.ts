import { randomBytes } from "node:crypto"
import type { SQL } from "bun"
import { Hono } from "hono"
import { bellConfig } from "../bell-indexer"
import { isPlatformOperator } from "../http/auth-middleware"
import {
	type AppEnv,
	type Identity,
	isUuid,
	readJsonBody,
	str,
} from "../http/context"
import { sha256Hex } from "../lib/hash"

async function acceptInvitation(
	sql: SQL,
	user: Identity,
	token: string,
): Promise<string | false | null> {
	return sql.begin(async (tx) => {
		const [draft] = await tx<{ project_id: string }[]>`
			SELECT project_id FROM project_invitations WHERE token_hash = ${sha256Hex(token)} AND email = ${user.email}`
		if (!draft) return null
		const [project] = await tx<{ status: string }[]>`
			SELECT status FROM projects WHERE project_id = ${draft.project_id} FOR UPDATE`
		const [invitation] = await tx<
			{
				invitation_id: string
				project_id: string
				role: string
				accepted_at: string | null
			}[]
		>`
			SELECT invitation_id, project_id, role, accepted_at FROM project_invitations
			WHERE token_hash = ${sha256Hex(token)} AND email = ${user.email}
				AND revoked_at IS NULL AND expires_at > now() FOR UPDATE`
		if (!invitation) return null
		const { project_id: projectId, role } = invitation
		const [existing] = await tx<{ role: string; status: string }[]>`
			SELECT role, status FROM project_memberships WHERE project_id = ${projectId} AND user_id = ${user.userId}`
		if (invitation.accepted_at)
			return existing?.status === "active" && existing.role === role
				? projectId
				: null
		if (
			project?.status !== "draft" ||
			(existing && (existing.role !== role || existing.status !== "active"))
		)
			return false
		if (role !== "provider") {
			const [occupant] = await tx<{ user_id: string }[]>`
				SELECT user_id FROM project_memberships
				WHERE project_id = ${projectId} AND role = ${role} AND status = 'active' AND user_id <> ${user.userId}`
			if (occupant) return false
		}
		await tx`INSERT INTO project_memberships (project_id, user_id, role)
			VALUES (${projectId}, ${user.userId}, ${role}) ON CONFLICT (project_id, user_id) DO NOTHING`
		if (role === "arbiter")
			await tx`UPDATE projects SET arbiter_user_id = ${user.userId} WHERE project_id = ${projectId}`
		await tx`UPDATE project_invitations SET accepted_at = now() WHERE invitation_id = ${invitation.invitation_id}`
		await tx`INSERT INTO project_audit_events (project_id, actor_user_id, event_type)
			VALUES (${projectId}, ${user.userId}, 'invitation_accepted')`
		return projectId
	})
}

function isPlatformAdmin(email: string): boolean {
	const admins = (process.env.PLATFORM_ADMIN_EMAILS || "")
		.split(",")
		.map((v) => v.trim().toLowerCase())
	return admins.includes(email)
}

export function createAccountRoutes(sql: SQL): Hono<AppEnv> {
	const app = new Hono<AppEnv>()

	app.get("/api/projects", async (c) => {
		const user = c.get("user")
		const projects = await sql`
			SELECT p.project_id, p.name, p.chain_project_id::text, p.contract_id, p.status, p.created_at, m.role
			FROM projects p JOIN project_memberships m USING (project_id)
			WHERE m.user_id = ${user.userId} AND m.status = 'active' ORDER BY p.created_at DESC`
		return c.json({ projects })
	})

	app.get("/api/admin/bell/rooms", async (c) => {
		const config = bellConfig()
		if (!config) return c.json({ error: "Bell is not configured" }, 503)
		if (!(await isPlatformOperator(c.get("user")))) {
			return c.json({ error: "Platform operator wallet required" }, 403)
		}
		const projects = await sql`
			SELECT project_id, name, status, chain_project_id::text AS chain_project_id
			FROM projects WHERE chain_network = 'testnet' AND contract_id = ${config.contractId} AND status = 'active'
			ORDER BY created_at DESC`
		return c.json({ projects })
	})

	app.post("/api/rooms", async (c) => {
		const user = c.get("user")
		const name = str((await readJsonBody(c, true)).name)
		if (!name || name.length > 200)
			return c.json({ error: "Project name is required" }, 400)
		const projectId = await sql.begin(async (tx) => {
			const [business] = await tx<{ status: string }[]>`
				SELECT status FROM business_accounts WHERE user_id = ${user.userId} FOR UPDATE`
			if (business?.status !== "approved") return null
			const [project] = await tx<{ project_id: string }[]>`
				INSERT INTO projects (name, business_user_id, join_code) VALUES (${name}, ${user.userId}, ${randomBytes(8).toString("base64url").slice(0, 10)}) RETURNING project_id`
			const id = project?.project_id
			await tx`INSERT INTO project_memberships (project_id, user_id, role) VALUES (${id}, ${user.userId}, 'business')`
			await tx`INSERT INTO project_audit_events (project_id, actor_user_id, event_type) VALUES (${id}, ${user.userId}, 'room_created')`
			return id
		})
		return projectId
			? c.json({ projectId }, 201)
			: c.json({ error: "Business account approval required" }, 403)
	})

	app.get("/api/business-applications", async (c) => {
		const user = c.get("user")
		const [application] = await sql<{ status: string }[]>`
			SELECT status FROM business_accounts WHERE user_id = ${user.userId}`
		return c.json({ status: application?.status ?? null })
	})

	app.post("/api/business-applications", async (c) => {
		const user = c.get("user")
		await readJsonBody(c, true)
		await sql`INSERT INTO business_accounts (user_id) VALUES (${user.userId}) ON CONFLICT (user_id) DO NOTHING`
		const [application] = await sql<{ status: string }[]>`
			SELECT status FROM business_accounts WHERE user_id = ${user.userId}`
		return c.json({ userId: user.userId, status: application?.status }, 202)
	})

	app.get("/api/admin/business-accounts", async (c) => {
		if (!isPlatformAdmin(c.get("user").email))
			return c.json({ error: "Platform admin required" }, 403)
		const accounts = await sql`
			SELECT user_id AS "userId", u.email, u.display_name AS "displayName", b.status
			FROM business_accounts b JOIN app_users u USING (user_id) ORDER BY b.created_at DESC`
		return c.json({ accounts })
	})

	app.patch("/api/admin/business-accounts/:id", async (c) => {
		const user = c.get("user")
		if (!isPlatformAdmin(user.email))
			return c.json({ error: "Platform admin required" }, 403)
		const target = c.req.param("id")
		if (!isUuid(target)) return c.json({ error: "Not found" }, 404)
		const { status } = await readJsonBody(c, true)
		if (status !== "approved" && status !== "rejected")
			return c.json({ error: "Invalid status" }, 400)
		const [updated] = await sql<{ user_id: string }[]>`
			UPDATE business_accounts SET status = ${status}, reviewed_by = ${user.userId}, reviewed_at = now()
			WHERE user_id = ${target} RETURNING user_id`
		return updated
			? c.json({ status })
			: c.json({ error: "Application not found" }, 404)
	})

	app.post("/api/invitations/accept", async (c) => {
		const token = str((await readJsonBody(c, true)).token)
		const result = await acceptInvitation(sql, c.get("user"), token)
		if (result === false)
			return c.json({ error: "This role is unavailable" }, 409)
		return result
			? c.json({ projectId: result })
			: c.json({ error: "Invitation expired or invalid" }, 410)
	})

	return app
}
