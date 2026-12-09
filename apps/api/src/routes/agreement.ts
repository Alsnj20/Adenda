import { StrKey } from "@stellar/stellar-sdk"
import type { SQL } from "bun"
import { type Context, Hono } from "hono"
import {
	type AppEnv,
	type Identity,
	isUuid,
	readJsonBody,
	str,
} from "../http/context"
import {
	type AgreementAcceptance,
	type AgreementMember,
	agreementHash,
	buildAgreementPayload,
	filterAgreementForViewer,
	generateAgreementPdf,
} from "../services/pdf-agreement"
import {
	audit,
	getRoom,
	latestScope,
	membersOf,
	type Room,
} from "./rooms-helpers"

const SIGN_ROLES = ["business", "client", "provider"] as const

async function loadMembers(sql: SQL, room: Room): Promise<AgreementMember[]> {
	const [members, invitations] = await Promise.all([
		membersOf(sql, room),
		sql<{ email: string; accepted_at: string | null }[]>`
			SELECT lower(email) AS email, max(accepted_at) AS accepted_at
			FROM project_invitations WHERE project_id = ${room.project_id} GROUP BY lower(email)`,
	])
	const acceptedBy = new Map(
		invitations.map((row) => [
			row.email,
			row.accepted_at ? String(row.accepted_at) : null,
		]),
	)
	return members.map((member) => ({
		...member,
		invitedAcceptedAt: acceptedBy.get(member.email.toLowerCase()) ?? null,
	}))
}

async function loadAgreement(sql: SQL, room: Room) {
	const scope = await latestScope(sql, room.project_id)
	if (!scope) return null
	const [members, acceptances] = await Promise.all([
		loadMembers(sql, room),
		sql<AgreementAcceptance[]>`
			SELECT user_id::text AS "userId", email, role, wallet, agreement_hash AS hash, accepted_at::text AS "acceptedAt"
			FROM agreement_acceptances WHERE project_id = ${room.project_id} ORDER BY accepted_at`,
	])
	const payload = buildAgreementPayload({ room, scope, members })
	const hash = agreementHash(payload)
	return {
		payload,
		hash,
		revision: scope.revision,
		scopeHash: scope.hash,
		scopeAccepted: scope.accepted,
		acceptances: acceptances.filter((entry) => entry.hash === hash),
	}
}

async function resolveSigner(
	sql: SQL,
	roomId: string,
	user: Identity,
): Promise<{ room: Room } | { status: 404 | 403; error: string }> {
	if (!isUuid(roomId)) return { status: 404, error: "Room not found" }
	const room = await getRoom(sql, user, roomId)
	if (!room) {
		return { status: 404, error: "Room not found" }
	}
	if (
		!room.role ||
		!SIGN_ROLES.includes(room.role as (typeof SIGN_ROLES)[number])
	) {
		return {
			status: 403,
			error: "Business, client or provider membership required",
		}
	}
	return { room }
}

async function handleGetAgreement(
	sql: SQL,
	c: Context<AppEnv>,
	room: Room,
	user: Identity,
) {
	const agreement = await loadAgreement(sql, room)
	if (!agreement) {
		return c.json({ agreement: null, hint: "PUBLISH_SCOPE_FIRST" }, 200)
	}
	const slice = filterAgreementForViewer(
		agreement.payload,
		agreement.acceptances,
		room.role,
		user.userId,
		user.wallets,
	)
	return c.json({
		agreement: {
			hash: agreement.hash,
			revision: agreement.revision,
			scopeHash: agreement.scopeHash,
			scopeAccepted: agreement.scopeAccepted,
			name: slice.payload.name,
			status: slice.payload.status,
			payoutMode: slice.payload.payoutMode,
			description: slice.payload.description,
			deliverables: slice.payload.deliverables,
			parties: slice.payload.parties.map((party) => ({
				email: party.email,
				role: party.role,
				wallets: party.wallets,
			})),
			acceptances: slice.acceptances,
			otherAcceptanceCount: slice.otherAcceptanceCount,
			acceptedByMe: slice.acceptances.some(
				(entry) => entry.userId === user.userId,
			),
		},
	})
}

async function handleGetAgreementPdf(
	sql: SQL,
	c: Context<AppEnv>,
	room: Room,
	user: Identity,
) {
	const agreement = await loadAgreement(sql, room)
	if (!agreement) {
		return c.json(
			{ error: "Publish a scope revision before signing the agreement" },
			409,
		)
	}
	const slice = filterAgreementForViewer(
		agreement.payload,
		agreement.acceptances,
		room.role,
		user.userId,
		user.wallets,
	)
	const bytes = generateAgreementPdf({
		payload: slice.payload,
		hash: agreement.hash,
		acceptances: slice.acceptances,
		otherAcceptanceCount: slice.otherAcceptanceCount,
	})
	return new Response(bytes as BodyInit, {
		status: 200,
		headers: {
			"Content-Type": "application/pdf",
			"Content-Disposition": `attachment; filename="acuerdo-fiduciario-${room.project_id.slice(0, 8)}.pdf"`,
			"Content-Length": String(bytes.byteLength),
		},
	})
}

async function handleAcceptAgreement(
	sql: SQL,
	c: Context<AppEnv>,
	room: Room,
	user: Identity,
	input: Record<string, unknown>,
) {
	const agreement = await loadAgreement(sql, room)
	if (!agreement) {
		return c.json(
			{ error: "Publish a scope revision before signing the agreement" },
			409,
		)
	}
	const hash = str(input.hash)
	if (!/^[0-9a-f]{64}$/.test(hash)) {
		return c.json({ error: "Agreement hash is required" }, 400)
	}
	if (hash !== agreement.hash) {
		return c.json({ error: "Stale agreement hash", hash: agreement.hash }, 409)
	}
	const wallet = str(input.wallet)
	if (wallet && !StrKey.isValidEd25519PublicKey(wallet)) {
		return c.json({ error: "Invalid wallet address" }, 400)
	}
	const [row] = await sql.begin(async (tx) => {
		const inserted = await tx<AgreementAcceptance[]>`
			INSERT INTO agreement_acceptances (project_id, user_id, email, role, wallet, agreement_hash)
			VALUES (${room.project_id}, ${user.userId}, ${user.email}, ${room.role}, ${wallet || null}, ${hash})
			ON CONFLICT (project_id, user_id, agreement_hash) DO NOTHING
			RETURNING user_id::text AS "userId", email, role, wallet, agreement_hash AS hash, accepted_at::text AS "acceptedAt"`
		if (inserted.length > 0) {
			await audit(tx, room, user, "agreement_accepted", {
				hash,
				wallet: wallet || null,
			})
			return inserted
		}
		return tx<AgreementAcceptance[]>`
			SELECT user_id::text AS "userId", email, role, wallet, agreement_hash AS hash, accepted_at::text AS "acceptedAt"
			FROM agreement_acceptances
			WHERE project_id = ${room.project_id} AND user_id = ${user.userId} AND agreement_hash = ${hash}`
	})
	if (!row) return c.json({ error: "Acceptance could not be recorded" }, 500)
	return c.json({ accepted: true, hash: row.hash, acceptedAt: row.acceptedAt })
}

export function createAgreementRoutes(sql: SQL): Hono<AppEnv> {
	const app = new Hono<AppEnv>()

	app.get("/api/rooms/:id/agreement", async (c) => {
		const user = c.get("user")
		const resolved = await resolveSigner(sql, c.req.param("id"), user)
		if (!("room" in resolved))
			return c.json({ error: resolved.error }, resolved.status)
		return handleGetAgreement(sql, c, resolved.room, user)
	})

	app.get("/api/rooms/:id/agreement.pdf", async (c) => {
		const user = c.get("user")
		const resolved = await resolveSigner(sql, c.req.param("id"), user)
		if (!("room" in resolved))
			return c.json({ error: resolved.error }, resolved.status)
		return handleGetAgreementPdf(sql, c, resolved.room, user)
	})

	app.post("/api/rooms/:id/agreement/accept", async (c) => {
		const user = c.get("user")
		const resolved = await resolveSigner(sql, c.req.param("id"), user)
		if (!("room" in resolved))
			return c.json({ error: resolved.error }, resolved.status)
		return handleAcceptAgreement(
			sql,
			c,
			resolved.room,
			user,
			await readJsonBody(c, true),
		)
	})

	return app
}
