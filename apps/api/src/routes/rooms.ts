import { randomBytes } from "node:crypto"
import type { SQL } from "bun"
import { type Context, Hono } from "hono"
import { appOrigin, sendMail } from "../auth"
import { isPlatformOperator } from "../http/auth-middleware"
import {
	type AppEnv,
	type Identity,
	integerId,
	isUuid,
	readJsonBody,
	str,
} from "../http/context"
import { sha256Hex } from "../lib/hash"
import { handleBellAction } from "./bell"
import { handleRoomActions } from "./rooms-actions"
import { activateRoom } from "./rooms-activate"
import {
	audit,
	contractId,
	getRoom,
	latestScope,
	normalizeScope,
	type Room,
} from "./rooms-helpers"
import { shareLink } from "./rooms-share"
import { buildRoomView } from "./rooms-view"

async function handleRoom(
	sql: SQL,
	c: Context<AppEnv>,
	part: string,
	room: Room,
	user: Identity,
	input: Record<string, unknown>,
): Promise<Response | undefined> {
	const id = room.project_id
	if (c.req.method === "GET") {
		if (part === "") return c.json(await buildRoomView(sql, room, user))
		if (
			part === "scope" &&
			(room.role === "business" || room.role === "client")
		) {
			return c.json(await latestScope(sql, id))
		}
		return
	}
	if (part === "scope/accept" && c.req.method === "POST") {
		if (room.role !== "client")
			return c.json({ error: "Client membership required" }, 403)
		const { revision, hash } = input
		if (
			typeof revision !== "number" ||
			!Number.isSafeInteger(revision) ||
			revision < 1 ||
			typeof hash !== "string"
		) {
			return c.json({ error: "Revision and hash are required" }, 400)
		}
		const accepted = await sql.begin(async (tx) => {
			await tx`SELECT project_id FROM projects WHERE project_id = ${id} FOR UPDATE`
			const [result] = await tx<{ scope_hash: string }[]>`
				UPDATE project_scope_revisions r SET accepted_by = ${user.userId}, accepted_at = COALESCE(r.accepted_at, now())
				WHERE r.project_id = ${id} AND r.revision = ${revision} AND r.scope_hash = ${hash}
					AND (r.accepted_by IS NULL OR r.accepted_by = ${user.userId})
					AND r.revision = (SELECT MAX(current.revision) FROM project_scope_revisions current WHERE current.project_id = r.project_id)
				RETURNING r.scope_hash`
			if (result)
				await audit(tx, room, user, "scope_accepted", { revision, hash })
			return Boolean(result)
		})
		return accepted
			? c.json({ accepted, hash })
			: c.json({ error: "Scope revision unavailable" }, 409)
	}
	if (room.role !== "business")
		return c.json({ error: "Business membership required" }, 403)
	if (part === "scope" && c.req.method === "POST") {
		const scope = normalizeScope(input.scope)
		if (!scope) return c.json({ error: "Invalid project scope" }, 400)
		const hash = sha256Hex(scope)
		const revision = await sql.begin(async (tx) => {
			const [project] = await tx<
				{ status: string }[]
			>`SELECT status FROM projects WHERE project_id = ${id} FOR UPDATE`
			if (project?.status !== "draft") return null
			const [next] = await tx<{ revision: number }[]>`
				SELECT COALESCE(MAX(revision), 0) + 1 AS revision FROM project_scope_revisions WHERE project_id = ${id}`
			const nextRevision = next?.revision
			await tx`INSERT INTO project_scope_revisions (project_id, revision, scope_hash, scope, created_by)
				VALUES (${id}, ${nextRevision}, ${hash}, ${JSON.stringify(scope)}::text::jsonb, ${user.userId})`
			await audit(tx, room, user, "scope_created", {
				revision: nextRevision,
				hash,
			})
			return nextRevision
		})
		return revision
			? c.json({ revision, hash }, 201)
			: c.json({ error: "Room is no longer a draft" }, 409)
	}
	if (part === "share-link" && c.req.method === "POST")
		return shareLink(sql, c, id, input)
	if (part === "activate" && c.req.method === "POST") {
		return activateRoom(sql, c, room, user, input.chainProjectId)
	}
	if (part === "invitations" && c.req.method === "POST") {
		const email = str(input.email).toLowerCase()
		const role = input.role
		// Wallet is OPTIONAL enrichment (identity binding + payee prefill only).
		// It never blocks the invite flow and never redirects payment: payout
		// always goes to the deliverable payee set by the business.
		const rawWallet = input.wallet
		let wallet: string | null = null
		if (typeof rawWallet === "string" && rawWallet.trim() !== "") {
			const candidate = rawWallet.trim()
			if (!/^G[A-Z2-7]{55}$/.test(candidate)) {
				return c.json(
					{ error: "Optional wallet must be a valid Stellar address (G…)" },
					400,
				)
			}
			wallet = candidate
		} else if (
			rawWallet !== undefined &&
			rawWallet !== null &&
			!(typeof rawWallet === "string" && rawWallet.trim() === "")
		) {
			return c.json(
				{ error: "Optional wallet must be a valid Stellar address (G…)" },
				400,
			)
		}
		if (
			!/^[^@\s]+@[^@\s]+$/.test(email) ||
			email.length > 254 ||
			email === user.email ||
			(role !== "client" && role !== "provider" && role !== "arbiter")
		) {
			return c.json({ error: "Valid invited email and role are required" }, 400)
		}
		if (room.status !== "draft")
			return c.json(
				{ error: "Send invitations while the room is a draft" },
				409,
			)
		const token = randomBytes(32).toString("base64url")
		const [invite] = await sql<{ invitation_id: string }[]>`
		INSERT INTO project_invitations (project_id, email, role, wallet, token_hash, expires_at)
		VALUES (${id}, ${email}, ${role}, ${wallet}, ${sha256Hex(token)}, now() + interval '7 days')
		ON CONFLICT (project_id, email, role) DO UPDATE SET token_hash = EXCLUDED.token_hash,
			expires_at = EXCLUDED.expires_at, revoked_at = NULL, wallet = EXCLUDED.wallet
		WHERE project_invitations.accepted_at IS NULL RETURNING invitation_id`
		if (!invite)
			return c.json({ error: "This invitation was already accepted" }, 409)
		try {
			await sendMail(
				email,
				"Invitación a un proyecto de Adenda",
				`Abre este enlace para entrar al proyecto: ${appOrigin}/invite?token=${token}`,
			)
		} catch {
			return c.json(
				{ error: "Email delivery failed. Try sending the invitation again." },
				503,
			)
		}
		await audit(sql, room, user, "invitation_created", { email, role })
		return c.json({ invitationId: invite.invitation_id }, 201)
	}
	if (c.req.method === "DELETE" && part.startsWith("members/")) {
		const target = part.slice("members/".length)
		if (!isUuid(target)) return c.json({ error: "Invalid member ID" }, 400)
		const draft = await sql.begin(async (tx) => {
			const [project] = await tx<
				{ status: string }[]
			>`SELECT status FROM projects WHERE project_id = ${id} FOR UPDATE`
			if (project?.status !== "draft") return false
			const [updated] = await tx<{ user_id: string; role: string }[]>`
				UPDATE project_memberships SET status = 'revoked'
				WHERE project_id = ${id} AND user_id = ${target} AND role <> 'business' AND status = 'active'
				RETURNING user_id, role`
			if (updated?.role === "arbiter")
				await tx`UPDATE projects SET arbiter_user_id = NULL WHERE project_id = ${id}`
			if (updated)
				await audit(tx, room, user, "member_revoked", { userId: target })
			return true
		})
		if (!draft)
			return c.json(
				{ error: "Members cannot be removed after the room is activated" },
				409,
			)
		return c.body(null, 204)
	}
}

async function dispatchRoom(
	sql: SQL,
	c: Context<AppEnv>,
	id: string,
	part: string,
	byChainId: boolean,
): Promise<Response> {
	if (byChainId) {
		if (!part || !/^\d+$/.test(id)) return c.json({ error: "Not found" }, 404)
		if (!integerId(id))
			return c.json({ error: "Invalid Stellar project ID" }, 400)
	} else if (!isUuid(id)) {
		return c.json({ error: "Not found" }, 404)
	}
	const user = c.get("user")
	const room = await getRoom(sql, user, id, byChainId)
	if (!room || (room.contract_id && room.contract_id !== contractId())) {
		return c.json({ error: "Room not found" }, 404)
	}
	if (
		!room.role &&
		room.status === "active" &&
		(await isPlatformOperator(user, room.contract_id))
	) {
		room.role = "operator"
	}
	if (part === "bell" || part.startsWith("bell/")) {
		return (
			(await handleBellAction(sql, c, part, room, user)) ??
			c.json({ error: "Not found" }, 404)
		)
	}
	if (!room.role)
		return c.json({ error: "Active room membership required" }, 403)
	const hasBody =
		c.req.method === "POST" ||
		c.req.method === "PUT" ||
		c.req.method === "PATCH"
	const input = hasBody ? await readJsonBody(c, true) : {}
	return (
		(await handleRoomActions(sql, c, room, part, user, input)) ??
		(await handleRoom(sql, c, part, room, user, input)) ??
		c.json({ error: "Not found" }, 404)
	)
}

export function createRoomRoutes(sql: SQL): Hono<AppEnv> {
	const app = new Hono<AppEnv>()
	app.all("/api/rooms/:id", (c) =>
		dispatchRoom(sql, c, c.req.param("id"), "", false),
	)
	app.all("/api/rooms/:id/*", (c) => {
		const id = c.req.param("id")
		const part = c.req.path
			.slice(`/api/rooms/${id}/`.length)
			.replace(/\/+$/, "")
		return dispatchRoom(sql, c, id, part, false)
	})
	app.all("/api/projects/:id/*", (c) => {
		const id = c.req.param("id")
		const part = c.req.path
			.slice(`/api/projects/${id}/`.length)
			.replace(/\/+$/, "")
		return dispatchRoom(sql, c, id, part, true)
	})
	return app
}
