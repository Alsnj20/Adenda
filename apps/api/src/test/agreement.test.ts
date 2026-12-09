import { describe, expect, test } from "bun:test"
import { Keypair } from "@stellar/stellar-sdk"
import type { Hono } from "hono"
import { appOrigin } from "../auth"
import { sha256Hex } from "../lib/hash"
import type { Room, Scope } from "../routes/rooms-helpers"
import { agreementHash, buildAgreementPayload } from "../services/pdf-agreement"
import {
	bootTestDb,
	type FakeSession,
	makeFakeAuth,
	makeTestApp,
	type TestDb,
} from "./harness"

function createSessions(): Map<string, FakeSession> {
	return new Map([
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
			"provider",
			{
				id: "u-prov",
				email: "provider@adenda.test",
				name: "Provider",
				emailVerified: true,
				sessionId: "s-prov",
			},
		],
		[
			"arbiter",
			{
				id: "u-arb",
				email: "arbiter@adenda.test",
				name: "Arbiter",
				emailVerified: true,
				sessionId: "s-arb",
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
	opts: { method?: string; session?: string; body?: unknown } = {},
): Request {
	const headers: Record<string, string> = { Origin: appOrigin }
	if (opts.session) headers["x-test-session"] = opts.session
	if (opts.body !== undefined) headers["Content-Type"] = "application/json"
	return new Request(new URL(path, appOrigin), {
		method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
		headers,
		body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
	})
}

const admin = Keypair.random().publicKey()
const funder = Keypair.random().publicKey()
const providerPayee = Keypair.random().publicKey()
const businessPayee = Keypair.random().publicKey()

function scopeBody(description: string) {
	return {
		scope: {
			description,
			admin,
			funder,
			payoutMode: "ByDeliverable",
			deliverables: [
				{
					title: "Portal operativo",
					description: "Pantallas del portal.",
					payee: providerPayee,
					amount: "50000000",
					deadline: "1800000000",
					dependencies: [],
				},
				{
					title: "Auditoria integral",
					description: "Revision integral.",
					payee: businessPayee,
					amount: "35000000",
					deadline: "1800100000",
					dependencies: ["1"],
				},
			],
		},
	}
}

interface RoomSetup {
	app: Hono
	sql: TestDb["sql"]
	projectId: string
}

async function setupRoom(): Promise<RoomSetup> {
	const { sql } = await bootTestDb()
	const app = makeTestApp(sql, makeFakeAuth(createSessions(), sql))
	const applied = await app.request(
		req("/api/business-applications", { session: "business", body: {} }),
	)
	expect(applied.status).toBe(202)
	await sql`UPDATE business_accounts SET status = 'approved'`
	const created = await app.request(
		req("/api/rooms", {
			session: "business",
			body: { name: "Acuerdo Demo Santa Cruz" },
		}),
	)
	expect(created.status).toBe(201)
	const { projectId } = (await created.json()) as { projectId: string }
	const invites = [
		{ session: "client", email: "client@adenda.test", role: "client" },
		{ session: "provider", email: "provider@adenda.test", role: "provider" },
		{ session: "arbiter", email: "arbiter@adenda.test", role: "arbiter" },
	]
	for (const invite of invites) {
		const token = `hermetic-agreement-${invite.role}-token`
		await sql`INSERT INTO project_invitations (project_id, email, role, token_hash, expires_at)
			VALUES (${projectId}, ${invite.email}, ${invite.role}, ${sha256Hex(token)}, now() + interval '7 days')`
		const accepted = await app.request(
			req("/api/invitations/accept", {
				session: invite.session,
				body: { token },
			}),
		)
		expect(accepted.status).toBe(200)
	}
	const scoped = await app.request(
		req(`/api/rooms/${projectId}/scope`, {
			session: "business",
			body: scopeBody("Alcance inicial."),
		}),
	)
	expect(scoped.status).toBe(201)
	return { app, sql, projectId }
}

async function agreementView(app: Hono, projectId: string, session: string) {
	const res = await app.request(
		req(`/api/rooms/${projectId}/agreement`, { session }),
	)
	expect(res.status).toBe(200)
	const body = (await res.json()) as {
		agreement: {
			hash: string
			revision: number
			acceptances: { userId: string; email: string; hash: string }[]
			acceptedByMe: boolean
		} | null
	}
	if (!body.agreement) throw new Error("expected agreement view")
	return body.agreement
}

describe("off-chain fiduciary agreement per room", () => {
	test("agreement hash is deterministic and scope-sensitive", async () => {
		const fakeRoom = {
			project_id: "00000000-0000-0000-0000-000000000001",
			name: "Acuerdo Demo Santa Cruz",
			status: "draft",
			chain_project_id: null,
			chain_network: "testnet",
			metadata_pid: "-1",
			contract_id: null,
			join_code: null,
			role: "business",
		} satisfies Room
		const scope: Scope = {
			description: "Alcance inicial.",
			admin,
			funder,
			payoutMode: "ByDeliverable",
			deliverables: [
				{
					title: "Portal operativo",
					description: "UI",
					payee: providerPayee,
					amount: "50000000",
					deadline: "1800000000",
					dependencies: [],
				},
			],
		}
		const members = (order: "asc" | "desc") => {
			const list = [
				{
					userId: "u-biz",
					email: "business@adenda.test",
					role: "business" as const,
					wallets: [businessPayee],
					invitedAcceptedAt: null,
				},
				{
					userId: "u-client",
					email: "client@adenda.test",
					role: "client" as const,
					wallets: [funder],
					invitedAcceptedAt: null,
				},
			]
			return order === "asc" ? list : [...list].reverse()
		}
		const first = buildAgreementPayload({
			room: fakeRoom,
			scope: { revision: 1, hash: "f".repeat(64), accepted: true, scope },
			members: members("asc"),
		})
		const reordered = buildAgreementPayload({
			room: fakeRoom,
			scope: { revision: 1, hash: "f".repeat(64), accepted: true, scope },
			members: members("desc"),
		})
		expect(agreementHash(first)).toBe(agreementHash(reordered))
		expect(agreementHash(first)).toMatch(/^[0-9a-f]{64}$/)
		const changed = buildAgreementPayload({
			room: fakeRoom,
			scope: {
				revision: 2,
				hash: "e".repeat(64),
				accepted: false,
				scope: { ...scope, description: "Alcance ampliado." },
			},
			members: members("asc"),
		})
		expect(agreementHash(changed)).not.toBe(agreementHash(first))
	})

	test("GET agreement without scope returns 200 null state", async () => {
		const { app, sql, projectId } = await setupRoom()
		try {
			await sql`DELETE FROM project_scope_revisions WHERE project_id = ${projectId}`
			const res = await app.request(
				req(`/api/rooms/${projectId}/agreement`, { session: "business" }),
			)
			expect(res.status).toBe(200)
			const body = (await res.json()) as { agreement: unknown; hint: string }
			expect(body.agreement).toBeNull()
			expect(body.hint).toBe("PUBLISH_SCOPE_FIRST")
		} finally {
			await sql.close()
		}
	})

	test("accept is idempotent per user+hash and role-gated", async () => {
		const { app, sql, projectId } = await setupRoom()
		try {
			const { hash } = await agreementView(app, projectId, "business")
			for (const session of ["business", "client", "provider"]) {
				const res = await app.request(
					req(`/api/rooms/${projectId}/agreement/accept`, {
						session,
						body: { hash },
					}),
				)
				expect(res.status).toBe(200)
				expect(await res.json()).toMatchObject({ accepted: true, hash })
			}
			// Repeat: idempotent, still one row per user.
			const repeat = await app.request(
				req(`/api/rooms/${projectId}/agreement/accept`, {
					session: "business",
					body: { hash },
				}),
			)
			expect(repeat.status).toBe(200)
			const rows = await sql<{ count: string }[]>`
				SELECT count(*)::text AS count FROM agreement_acceptances
				WHERE project_id = ${projectId} AND agreement_hash = ${hash}`
			expect(rows[0]?.count).toBe("3")

			// Outsider and arbiter are gated out.
			expect(
				(
					await app.request(
						req(`/api/rooms/${projectId}/agreement`, { session: "outsider" }),
					)
				).status,
			).toBe(403)
			expect(
				(
					await app.request(
						req(`/api/rooms/${projectId}/agreement/accept`, {
							session: "outsider",
							body: { hash },
						}),
					)
				).status,
			).toBe(403)
			expect(
				(
					await app.request(
						req(`/api/rooms/${projectId}/agreement`, { session: "arbiter" }),
					)
				).status,
			).toBe(403)
			expect(
				(
					await app.request(
						req(`/api/rooms/${projectId}/agreement/accept`, {
							session: "arbiter",
							body: { hash },
						}),
					)
				).status,
			).toBe(403)

			// Invalid hash shape is rejected.
			expect(
				(
					await app.request(
						req(`/api/rooms/${projectId}/agreement/accept`, {
							session: "business",
							body: { hash: "nope" },
						}),
					)
				).status,
			).toBe(400)
		} finally {
			await sql.close()
		}
	})

	test("agreement PDF carries magic bytes, parties and hash", async () => {
		const { app, sql, projectId } = await setupRoom()
		try {
			const { hash } = await agreementView(app, projectId, "business")
			await app.request(
				req(`/api/rooms/${projectId}/agreement/accept`, {
					session: "business",
					body: { hash },
				}),
			)
			const res = await app.request(
				req(`/api/rooms/${projectId}/agreement.pdf`, { session: "business" }),
			)
			expect(res.status).toBe(200)
			expect(res.headers.get("Content-Type")).toBe("application/pdf")
			const latin1 = Buffer.from(await res.arrayBuffer()).toString("latin1")
			expect(latin1.startsWith("%PDF-1.4")).toBe(true)
			expect(latin1).toContain("Acuerdo Demo Santa Cruz")
			expect(latin1).toContain(hash)
			expect(latin1).toContain(hash.slice(0, 16))
			expect(latin1).toContain("business@adenda.test")
			expect(latin1).toContain("client@adenda.test")
			expect(latin1).toContain("$5.00 USDC")
		} finally {
			await sql.close()
		}
	})

	test("stale hash is rejected after a scope change and the new hash signs cleanly", async () => {
		const { app, sql, projectId } = await setupRoom()
		try {
			const { hash: oldHash } = await agreementView(app, projectId, "business")
			const acceptOld = await app.request(
				req(`/api/rooms/${projectId}/agreement/accept`, {
					session: "business",
					body: { hash: oldHash },
				}),
			)
			expect(acceptOld.status).toBe(200)

			const rescoped = await app.request(
				req(`/api/rooms/${projectId}/scope`, {
					session: "business",
					body: scopeBody("Alcance ampliado."),
				}),
			)
			expect(rescoped.status).toBe(201)
			const { hash: newHash } = await agreementView(app, projectId, "business")
			expect(newHash).not.toBe(oldHash)

			const stale = await app.request(
				req(`/api/rooms/${projectId}/agreement/accept`, {
					session: "client",
					body: { hash: oldHash },
				}),
			)
			expect(stale.status).toBe(409)
			expect(await stale.json()).toMatchObject({ hash: newHash })

			const fresh = await app.request(
				req(`/api/rooms/${projectId}/agreement/accept`, {
					session: "client",
					body: { hash: newHash },
				}),
			)
			expect(fresh.status).toBe(200)
			const view = await agreementView(app, projectId, "client")
			expect(view.acceptances).toHaveLength(1)
			expect(view.acceptedByMe).toBe(true)
		} finally {
			await sql.close()
		}
	})
})
