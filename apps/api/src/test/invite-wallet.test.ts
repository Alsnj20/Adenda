import { describe, expect, mock, test } from "bun:test"
import { resolve } from "node:path"
import { Keypair } from "@stellar/stellar-sdk"
import type { SQL } from "bun"
import type { Hono } from "hono"
import { appOrigin } from "../auth"
import { runMigrations } from "../db"
import { sha256Hex } from "../lib/hash"
import {
	bootPgliteSql,
	type FakeSession,
	makeFakeAuth,
	makeTestApp,
	withTestDb,
} from "./harness"

declare module "bun:test" {
	const mock: { module(id: string, factory: () => unknown): void }
}
// Hermetic SMTP: the invite endpoint sends mail on success. Bun hoists
// mock.module above the static imports, so the stubbed transport is used.
mock.module("nodemailer", () => ({
	default: {
		createTransport: () => ({
			sendMail: async () => ({ messageId: "stubbed-invite" }),
		}),
	},
}))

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
		method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
		headers,
		body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
	})
}

async function createDraftRoom(sql: SQL, app: Hono): Promise<string> {
	// Materialize app_users via the auth middleware, then approve directly.
	await app.request(req("/api/projects", { session: "business" }))
	await sql`INSERT INTO business_accounts (user_id, status)
		VALUES ((SELECT user_id FROM app_users WHERE email = 'business@adenda.test'), 'approved')
		ON CONFLICT (user_id) DO UPDATE SET status = 'approved'`
	const created = await app.request(
		req("/api/rooms", {
			session: "business",
			body: { name: "Invite Wallet Room" },
		}),
	)
	expect(created.status).toBe(201)
	const { projectId } = (await created.json()) as { projectId: string }
	return projectId
}

describe("invite wallet (006)", () => {
	test("006 migration file is idempotent and backfills NULL", async () => {
		const { sql } = await bootPgliteSql()
		try {
			await runMigrations(sql)
			const source = await Bun.file(
				resolve(import.meta.dir, "../../migrations/006_invite_wallet.sql"),
			).text()
			// Re-applying the file directly must not fail (IF NOT EXISTS).
			await sql.unsafe(source).simple()
			await sql.unsafe(source).simple()
			const [col] = await sql<{ is_nullable: string }[]>`
				SELECT is_nullable FROM information_schema.columns
				WHERE table_name = 'project_invitations' AND column_name = 'wallet'`
			expect(col?.is_nullable).toBe("YES")
			const applied = await sql<{ version: string }[]>`
				SELECT version FROM schema_migrations ORDER BY version`
			expect(applied.map((r) => r.version)).toContain("006")
		} finally {
			await sql.close()
		}
	}, 15_000)

	test("wallet is optional: bad wallet rejected, empty ok, visible via API, preserved after accept", async () => {
		await withTestDb(async ({ sql }) => {
			const app = makeTestApp(sql, makeFakeAuth(createSessions(), sql))
			const projectId = await createDraftRoom(sql, app)
			const invitedWallet = Keypair.random().publicKey()
			const otherWallet = Keypair.random().publicKey()

			// Malformed wallet is rejected, invite is not stored.
			const bad = await app.request(
				req(`/api/rooms/${projectId}/invitations`, {
					session: "business",
					body: {
						email: "provider@adenda.test",
						role: "provider",
						wallet: "NOT_A_WALLET",
					},
				}),
			)
			expect(bad.status).toBe(400)
			expect(
				await sql`SELECT * FROM project_invitations WHERE email = 'provider@adenda.test'`,
			).toHaveLength(0)

			// Non-string wallet is rejected as well.
			const numeric = await app.request(
				req(`/api/rooms/${projectId}/invitations`, {
					session: "business",
					body: {
						email: "provider@adenda.test",
						role: "provider",
						wallet: 12345,
					},
				}),
			)
			expect(numeric.status).toBe(400)

			// Empty string counts as absent: invite succeeds with NULL wallet.
			const emptyOk = await app.request(
				req(`/api/rooms/${projectId}/invitations`, {
					session: "business",
					body: {
						email: "provider@adenda.test",
						role: "provider",
						wallet: "   ",
					},
				}),
			)
			expect(emptyOk.status).toBe(201)

			// Valid wallet is stored and visible via the room read (E2E-read).
			const withWallet = await app.request(
				req(`/api/rooms/${projectId}/invitations`, {
					session: "business",
					body: {
						email: "client@adenda.test",
						role: "client",
						wallet: invitedWallet,
					},
				}),
			)
			expect(withWallet.status).toBe(201)
			const room = await app.request(
				req(`/api/rooms/${projectId}`, { session: "business" }),
			)
			expect(room.status).toBe(200)
			const view = (await room.json()) as {
				pendingInvitations: {
					email: string
					role: string
					wallet: string | null
				}[]
			}
			const pendingByEmail: Record<string, { wallet: string | null }> = {}
			for (const invite of view.pendingInvitations) {
				pendingByEmail[invite.email] = { wallet: invite.wallet }
			}
			expect(pendingByEmail["client@adenda.test"]?.wallet).toBe(invitedWallet)
			expect(pendingByEmail["provider@adenda.test"]?.wallet).toBeNull()

			// Accept preserves the invited wallet display: the member row joins
			// memberships to invitations, so no membership column is needed.
			// Link a DIFFERENT wallet to also exercise the mismatch case.
			const token = "hermetic-accept-token"
			await sql`INSERT INTO project_invitations (project_id, email, role, wallet, token_hash, expires_at)
				VALUES (${projectId}, 'client@adenda.test', 'client', ${invitedWallet}, ${sha256Hex(token)}, now() + interval '7 days')
				ON CONFLICT (project_id, email, role) DO UPDATE SET wallet = EXCLUDED.wallet, token_hash = EXCLUDED.token_hash`
			await app.request(req("/api/projects", { session: "client" }))
			await sql`INSERT INTO wallet_links (user_id, network, public_key, verified_at)
				VALUES ((SELECT user_id FROM app_users WHERE email = 'client@adenda.test'), 'testnet', ${otherWallet}, now())
				ON CONFLICT DO NOTHING`
			const accepted = await app.request(
				req("/api/invitations/accept", {
					session: "client",
					body: { token },
				}),
			)
			expect(accepted.status).toBe(200)
			const after = await app.request(
				req(`/api/rooms/${projectId}`, { session: "business" }),
			)
			expect(after.status).toBe(200)
			const afterView = (await after.json()) as {
				members: {
					email: string
					wallets: string[]
					invitedWallet: string | null
				}[]
				pendingInvitations: { email: string }[]
			}
			const member = afterView.members.find(
				(m) => m.email === "client@adenda.test",
			)
			expect(member?.invitedWallet).toBe(invitedWallet)
			expect(member?.wallets).toEqual([otherWallet])
			expect(
				afterView.pendingInvitations.some(
					(i) => i.email === "client@adenda.test",
				),
			).toBe(false)
		})
	}, 15_000)
})
