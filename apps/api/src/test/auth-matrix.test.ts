import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { Keypair } from "@stellar/stellar-sdk"
import { appOrigin } from "../auth"
import { sha256Hex } from "../lib/hash"
import {
	type FakeSession,
	makeFakeAuth,
	makeTestApp,
	withTestDb,
} from "./harness"

function createSessions(): Map<string, FakeSession> {
	return new Map([
		[
			"unverified",
			{
				id: "u-unver",
				email: "unverified@adenda.test",
				name: "Unverified",
				emailVerified: false,
				sessionId: "s-unver",
			},
		],
		[
			"business",
			{
				id: "u-biz",
				email: "business@adenda.test",
				name: "Business",
				emailVerified: true,
				sessionId: "s-biz",
			},
		],
		[
			"admin",
			{
				id: "u-admin",
				email: "admin@adenda.test",
				name: "Admin",
				emailVerified: true,
				sessionId: "s-admin",
			},
		],
		[
			"client",
			{
				id: "u-client",
				email: "client@adenda.test",
				name: "Client",
				emailVerified: true,
				sessionId: "s-client",
			},
		],
		[
			"outsider",
			{
				id: "u-out",
				email: "outsider@adenda.test",
				name: "Outsider",
				emailVerified: true,
				sessionId: "s-out",
			},
		],
	])
}

function req(
	path: string,
	opts: {
		method?: string
		session?: string
		origin?: string
		body?: unknown
	} = {},
): Request {
	const headers: Record<string, string> = {}
	if (opts.origin !== undefined) headers.Origin = opts.origin
	else headers.Origin = appOrigin
	if (opts.session) headers["x-test-session"] = opts.session
	if (opts.body !== undefined) headers["Content-Type"] = "application/json"
	return new Request(new URL(path, appOrigin), {
		method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
		headers,
		body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
	})
}

describe("auth & role matrix (integrated Hono + Better Auth + PGlite)", () => {
	test("unauthenticated and unverified sessions are rejected with 401; untrusted Origin on POST returns 403", async () => {
		await withTestDb(async ({ sql }) => {
			const app = makeTestApp(sql, makeFakeAuth(createSessions(), sql))

			expect((await app.request(req("/api/projects"))).status).toBe(401)
			expect(
				(await app.request(req("/api/business-applications"))).status,
			).toBe(401)
			expect(
				(await app.request(req("/api/rooms", { body: { name: "No Auth" } })))
					.status,
			).toBe(401)
			expect(
				(await app.request(req("/api/projects", { session: "unverified" })))
					.status,
			).toBe(401)

			const badOrigin = await app.request(
				req("/api/rooms", {
					session: "business",
					origin: "https://evil.example",
					body: { name: "CSRF" },
				}),
			)
			expect(badOrigin.status).toBe(403)
			expect(await badOrigin.json()).toEqual({ error: "Untrusted origin" })

			const loopback = await app.request(
				req("/api/business-applications", {
					session: "business",
					origin: "http://127.0.0.1:5173",
					body: {},
				}),
			)
			expect(loopback.status).toBe(202)
			expect(loopback.headers.get("access-control-allow-origin")).toBe(
				"http://127.0.0.1:5173",
			)

			const prevCors = process.env.CORS_ORIGIN
			process.env.CORS_ORIGIN = "http://192.168.1.50:5173"
			try {
				const customOrigin = await app.request(
					req("/api/business-applications", {
						session: "business",
						origin: "http://192.168.1.50:5173",
						body: {},
					}),
				)
				expect(customOrigin.status).toBe(202)
				expect(customOrigin.headers.get("access-control-allow-origin")).toBe(
					"http://192.168.1.50:5173",
				)
			} finally {
				if (prevCors === undefined) delete process.env.CORS_ORIGIN
				else process.env.CORS_ORIGIN = prevCors
			}
		})
	})

	test("business approval, room creation, invitation acceptance, role boundaries, and SEP-53 wallet linking", async () => {
		const prevAdmins = process.env.PLATFORM_ADMIN_EMAILS
		process.env.PLATFORM_ADMIN_EMAILS = "admin@adenda.test"

		try {
			await withTestDb(async ({ sql }) => {
				const app = makeTestApp(sql, makeFakeAuth(createSessions(), sql))

				// Non-approved business cannot create a room
				expect(
					(
						await app.request(
							req("/api/rooms", {
								session: "business",
								body: { name: "Private Room" },
							}),
						)
					).status,
				).toBe(403)
				const ownApplication = (session: string) =>
					app.request(req("/api/business-applications", { session }))
				expect(await (await ownApplication("business")).json()).toEqual({
					status: null,
				})

				// Apply for business account (202)
				const applied = await app.request(
					req("/api/business-applications", { session: "business", body: {} }),
				)
				expect(applied.status).toBe(202)
				const { userId: bizUserId, status } = (await applied.json()) as {
					userId: string
					status: string
				}
				expect(status).toBe("pending")
				expect(await (await ownApplication("business")).json()).toEqual({
					status: "pending",
				})
				expect(await (await ownApplication("outsider")).json()).toEqual({
					status: null,
				})

				// Non-admin cannot approve
				expect(
					(
						await app.request(
							req(`/api/admin/business-accounts/${bizUserId}`, {
								method: "PATCH",
								session: "outsider",
								body: { status: "approved" },
							}),
						)
					).status,
				).toBe(403)

				// Platform admin approves business account
				const approved = await app.request(
					req(`/api/admin/business-accounts/${bizUserId}`, {
						method: "PATCH",
						session: "admin",
						body: { status: "approved" },
					}),
				)
				expect(approved.status).toBe(200)
				expect(await (await ownApplication("business")).json()).toEqual({
					status: "approved",
				})

				// Approved business creates room (201)
				const created = await app.request(
					req("/api/rooms", {
						session: "business",
						body: { name: "Private Room" },
					}),
				)
				expect(created.status).toBe(201)
				const { projectId } = (await created.json()) as { projectId: string }

				// Non-member cannot access room
				expect(
					(
						await app.request(
							req(`/api/rooms/${projectId}`, { session: "outsider" }),
						)
					).status,
				).toBe(403)
				expect(
					(
						await app.request(
							req(`/api/rooms/${projectId}`, { session: "client" }),
						)
					).status,
				).toBe(403)

				// Seed invitation directly (hermetic, no SMTP) and test acceptance
				const inviteToken = "hermetic-client-invite-token"
				await sql`INSERT INTO project_invitations (project_id, email, role, token_hash, expires_at)
					VALUES (${projectId}, 'client@adenda.test', 'client', ${sha256Hex(inviteToken)}, now() + interval '7 days')`

				// Outsider cannot accept client's invitation
				expect(
					(
						await app.request(
							req("/api/invitations/accept", {
								session: "outsider",
								body: { token: inviteToken },
							}),
						)
					).ok,
				).toBe(false)

				// Client accepts invitation -> can GET room, but cannot perform business-only actions
				const accepted = await app.request(
					req("/api/invitations/accept", {
						session: "client",
						body: { token: inviteToken },
					}),
				)
				expect(accepted.status).toBe(200)
				expect(
					(
						await app.request(
							req(`/api/rooms/${projectId}`, { session: "client" }),
						)
					).status,
				).toBe(200)
				expect(
					(
						await app.request(
							req(`/api/rooms/${projectId}/invitations`, {
								session: "client",
								body: { email: "outsider@adenda.test", role: "provider" },
							}),
						)
					).status,
				).toBe(403)

				// SEP-53 wallet challenge + signature verify + wrong user + replay
				const keypair = Keypair.random()
				const address = keypair.publicKey()
				const challengeRes = await app.request(
					req("/api/wallets/challenge", {
						session: "client",
						body: { address },
					}),
				)
				expect(challengeRes.status).toBe(200)
				const { challengeId, message } = (await challengeRes.json()) as {
					challengeId: string
					message: string
				}
				const digest = createHash("sha256")
					.update("Stellar Signed Message:\n")
					.update(message)
					.digest()
				const proof = {
					challengeId,
					signature: Buffer.from(keypair.sign(digest)).toString("base64"),
				}

				// Wrong user -> 403
				expect(
					(
						await app.request(
							req("/api/wallets/verify", { session: "outsider", body: proof }),
						)
					).status,
				).toBe(403)
				// Valid owner + signature -> 200
				const verified = await app.request(
					req("/api/wallets/verify", { session: "client", body: proof }),
				)
				expect(verified.status).toBe(200)
				expect(await verified.json()).toEqual({ publicKey: address })
				// Replay -> 403
				expect(
					(
						await app.request(
							req("/api/wallets/verify", { session: "client", body: proof }),
						)
					).status,
				).toBe(403)
			})
		} finally {
			if (prevAdmins === undefined) delete process.env.PLATFORM_ADMIN_EMAILS
			else process.env.PLATFORM_ADMIN_EMAILS = prevAdmins
		}
	})
})
