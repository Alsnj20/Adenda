import { describe, expect, test } from "bun:test"
import type { SQL } from "bun"
import { appOrigin } from "../auth"
import { createApp } from "../bootstrap/app"
import type { OnChainSnapshot } from "../db/types"
import { type FakeSession, makeFakeAuth, withTestDb } from "./harness"

const CONTRACT = "CCONTRACTPAUSETEST"

function sessions(): Map<string, FakeSession> {
	return new Map([
		[
			"business",
			{
				id: "pause-biz-auth",
				email: "biz@adenda.test",
				emailVerified: true,
				sessionId: "pause-biz-session",
			},
		],
		[
			"client",
			{
				id: "pause-client-auth",
				email: "client@adenda.test",
				emailVerified: true,
				sessionId: "pause-client-session",
			},
		],
		[
			"outsider",
			{
				id: "pause-outsider-auth",
				email: "outsider@adenda.test",
				emailVerified: true,
				sessionId: "pause-outsider-session",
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
function snap(nodes: { id: number; status: string }[]): OnChainSnapshot {
	return {
		verified: true,
		contractId: CONTRACT,
		rpcUrl: "http://localhost:9",
		project: { id: "7" },
		dashboard: {
			nodes: nodes.map((node) => ({
				id: String(node.id),
				status: node.status,
			})),
		},
	}
}

async function seedRoom(sql: SQL, status = "active", chainPid = 7) {
	const [biz] = await sql<{ user_id: string }[]>`
		INSERT INTO app_users (auth_user_id, email, display_name)
		VALUES ('pause-biz-auth', 'biz@adenda.test', 'Biz')
		ON CONFLICT (auth_user_id) DO UPDATE SET email = EXCLUDED.email
		RETURNING user_id`
	const [client] = await sql<{ user_id: string }[]>`
		INSERT INTO app_users (auth_user_id, email, display_name)
		VALUES ('pause-client-auth', 'client@adenda.test', 'Client')
		ON CONFLICT (auth_user_id) DO UPDATE SET email = EXCLUDED.email
		RETURNING user_id`
	const [room] = await sql<{ project_id: string; metadata_pid: string }[]>`
		INSERT INTO projects (name, business_user_id, status, chain_network, contract_id, chain_project_id)
		VALUES ('Pause Room', ${biz?.user_id}, ${status}, 'testnet', ${CONTRACT}, ${chainPid})
		RETURNING project_id, metadata_pid::text`
	if (!room || !biz || !client) throw new Error("Seeding failed")
	await sql`
		INSERT INTO project_memberships (project_id, user_id, role)
		VALUES (${room.project_id}, ${biz.user_id}, 'business'), (${room.project_id}, ${client.user_id}, 'client')`
	return room
}

async function seedDispute(
	sql: SQL,
	metadataPid: string,
	nid: number,
	action: "dispute" | "resolve",
) {
	const hash = "0".repeat(64)
	await sql`
		INSERT INTO projects_meta (pid, name, client, description, meta_hash)
		VALUES (${Number(metadataPid)}, 'R', 'C', '', ${hash})
		ON CONFLICT (pid) DO NOTHING`
	await sql`
		INSERT INTO nodes_meta (pid, nid, title, meta_hash)
		VALUES (${Number(metadataPid)}, ${nid}, 'Nodo', ${hash})
		ON CONFLICT (pid, nid) DO NOTHING`
	await sql`
		INSERT INTO dispute_logs (pid, nid, actor, action, note, evidence_uri, evidence_hash)
		VALUES (${Number(metadataPid)}, ${nid}, 'GCLIENT', ${action}, 'nota', '', ${hash})`
}

describe("rooms pause (off-chain status)", () => {
	test("role/state matrix, validation, and audit events", async () => {
		const prev = process.env.PUBLIC_ADENDA_CONTRACT_ID
		process.env.PUBLIC_ADENDA_CONTRACT_ID = CONTRACT
		try {
			await withTestDb(async ({ sql }) => {
				const app = createApp(sql, makeFakeAuth(sessions(), sql), {
					fetchSnapshot: async () => snap([{ id: 1, status: "Released" }]),
				})
				const room = await seedRoom(sql)

				// Unauthenticated -> 401
				expect(
					(
						await app.request(
							req(`/api/rooms/${room.project_id}/status`, {
								method: "PATCH",
								body: { status: "paused", reason: "x" },
							}),
						)
					).status,
				).toBe(401)
				// Non-member and non-business roles cannot change status
				expect(
					(
						await app.request(
							req(`/api/rooms/${room.project_id}/status`, {
								method: "PATCH",
								session: "outsider",
								body: { status: "paused", reason: "mantenimiento" },
							}),
						)
					).status,
				).toBe(403)
				expect(
					(
						await app.request(
							req(`/api/rooms/${room.project_id}/status`, {
								method: "PATCH",
								session: "client",
								body: { status: "paused", reason: "mantenimiento" },
							}),
						)
					).status,
				).toBe(403)

				// Validation: bad target, missing reason, over-long reason
				for (const body of [
					{ status: "completed", reason: "x" },
					{ status: "paused" },
					{ status: "paused", reason: "" },
					{ status: "paused", reason: "x".repeat(501) },
				]) {
					expect(
						(
							await app.request(
								req(`/api/rooms/${room.project_id}/status`, {
									method: "PATCH",
									session: "business",
									body,
								}),
							)
						).status,
					).toBe(400)
				}

				// Pause -> 200, then double pause -> 409
				const paused = await app.request(
					req(`/api/rooms/${room.project_id}/status`, {
						method: "PATCH",
						session: "business",
						body: { status: "paused", reason: "revisión de alcance" },
					}),
				)
				expect(paused.status).toBe(200)
				expect(await paused.json()).toEqual({ ok: true, status: "paused" })
				expect(
					(
						await app.request(
							req(`/api/rooms/${room.project_id}/status`, {
								method: "PATCH",
								session: "business",
								body: { status: "paused", reason: "otra vez" },
							}),
						)
					).status,
				).toBe(409)

				// Audit trail carries both events with reasons
				const resumed = await app.request(
					req(`/api/rooms/${room.project_id}/status`, {
						method: "PATCH",
						session: "business",
						body: { status: "active", reason: "revisión lista" },
					}),
				)
				expect(resumed.status).toBe(200)
				expect(await resumed.json()).toEqual({ ok: true, status: "active" })
				const events = await sql<{ event_type: string; details: string }[]>`
					SELECT event_type, details::text FROM project_audit_events
					WHERE project_id = ${room.project_id} AND event_type IN ('room_paused', 'room_resumed')
					ORDER BY event_id ASC`
				expect(events.map((e) => e.event_type)).toEqual([
					"room_paused",
					"room_resumed",
				])
				expect(events[0]?.details).toContain("revisión de alcance")

				// Resume while active -> 409
				expect(
					(
						await app.request(
							req(`/api/rooms/${room.project_id}/status`, {
								method: "PATCH",
								session: "business",
								body: { status: "active", reason: "nada" },
							}),
						)
					).status,
				).toBe(409)
			})
		} finally {
			if (prev === undefined) delete process.env.PUBLIC_ADENDA_CONTRACT_ID
			else process.env.PUBLIC_ADENDA_CONTRACT_ID = prev
		}
	})

	test("draft and completed rooms cannot pause or resume", async () => {
		const prev = process.env.PUBLIC_ADENDA_CONTRACT_ID
		process.env.PUBLIC_ADENDA_CONTRACT_ID = CONTRACT
		try {
			await withTestDb(async ({ sql }) => {
				const app = createApp(sql, makeFakeAuth(sessions(), sql), {
					fetchSnapshot: async () => snap([]),
				})
				for (const [index, status] of [
					"draft",
					"completed",
					"cancelled",
				].entries()) {
					const room = await seedRoom(sql, status, 70 + index)
					for (const target of ["paused", "active"]) {
						const res = await app.request(
							req(`/api/rooms/${room.project_id}/status`, {
								method: "PATCH",
								session: "business",
								body: { status: target, reason: "intento" },
							}),
						)
						expect(res.status).toBe(409)
					}
				}
			})
		} finally {
			if (prev === undefined) delete process.env.PUBLIC_ADENDA_CONTRACT_ID
			else process.env.PUBLIC_ADENDA_CONTRACT_ID = prev
		}
	})

	test("pause requires releasing Approved nodes first", async () => {
		const prev = process.env.PUBLIC_ADENDA_CONTRACT_ID
		process.env.PUBLIC_ADENDA_CONTRACT_ID = CONTRACT
		try {
			await withTestDb(async ({ sql }) => {
				let nodes = [
					{ id: 1, status: "Approved" },
					{ id: 2, status: "Released" },
				]
				const app = createApp(sql, makeFakeAuth(sessions(), sql), {
					fetchSnapshot: async () => snap(nodes),
				})
				const room = await seedRoom(sql)
				const blocked = await app.request(
					req(`/api/rooms/${room.project_id}/status`, {
						method: "PATCH",
						session: "business",
						body: { status: "paused", reason: "pausa" },
					}),
				)
				expect(blocked.status).toBe(409)
				const blockedBody: {
					error?: string
					code?: string
					releaseFirst?: string[]
				} = await blocked.json()
				expect(blockedBody.code).toBe("release_first")
				expect(blockedBody.releaseFirst).toEqual(["1"])
				expect(blockedBody.error).toContain("Release approved")
				// After releasing on-chain, retry succeeds
				nodes = [
					{ id: 1, status: "Released" },
					{ id: 2, status: "Released" },
				]
				const retried = await app.request(
					req(`/api/rooms/${room.project_id}/status`, {
						method: "PATCH",
						session: "business",
						body: { status: "paused", reason: "pausa" },
					}),
				)
				expect(retried.status).toBe(200)
			})
		} finally {
			if (prev === undefined) delete process.env.PUBLIC_ADENDA_CONTRACT_ID
			else process.env.PUBLIC_ADENDA_CONTRACT_ID = prev
		}
	})

	test("pause requires open disputes for Delivered nodes", async () => {
		const prev = process.env.PUBLIC_ADENDA_CONTRACT_ID
		process.env.PUBLIC_ADENDA_CONTRACT_ID = CONTRACT
		try {
			await withTestDb(async ({ sql }) => {
				const app = createApp(sql, makeFakeAuth(sessions(), sql), {
					fetchSnapshot: async () => snap([{ id: 2, status: "Delivered" }]),
				})
				const room = await seedRoom(sql)
				const blocked = await app.request(
					req(`/api/rooms/${room.project_id}/status`, {
						method: "PATCH",
						session: "business",
						body: { status: "paused", reason: "pausa" },
					}),
				)
				expect(blocked.status).toBe(409)
				const blockedBody: {
					error?: string
					code?: string
					disputeRequired?: string[]
				} = await blocked.json()
				expect(blockedBody.code).toBe("dispute_required")
				expect(blockedBody.disputeRequired).toEqual(["2"])
				expect(blockedBody.error).toContain("dispute")
				// Open dispute -> pause succeeds
				await seedDispute(sql, room.metadata_pid, 2, "dispute")
				const opened = await app.request(
					req(`/api/rooms/${room.project_id}/status`, {
						method: "PATCH",
						session: "business",
						body: { status: "paused", reason: "pausa" },
					}),
				)
				expect(opened.status).toBe(200)
			})
		} finally {
			if (prev === undefined) delete process.env.PUBLIC_ADENDA_CONTRACT_ID
			else process.env.PUBLIC_ADENDA_CONTRACT_ID = prev
		}
	})

	test("resolved disputes do not satisfy the pause requirement", async () => {
		const prev = process.env.PUBLIC_ADENDA_CONTRACT_ID
		process.env.PUBLIC_ADENDA_CONTRACT_ID = CONTRACT
		try {
			await withTestDb(async ({ sql }) => {
				const app = createApp(sql, makeFakeAuth(sessions(), sql), {
					fetchSnapshot: async () => snap([{ id: 3, status: "Delivered" }]),
				})
				const room = await seedRoom(sql)
				await seedDispute(sql, room.metadata_pid, 3, "dispute")
				await seedDispute(sql, room.metadata_pid, 3, "resolve")
				const blocked = await app.request(
					req(`/api/rooms/${room.project_id}/status`, {
						method: "PATCH",
						session: "business",
						body: { status: "paused", reason: "pausa" },
					}),
				)
				expect(blocked.status).toBe(409)
				const blockedBody: { code?: string } = await blocked.json()
				expect(blockedBody.code).toBe("dispute_required")
			})
		} finally {
			if (prev === undefined) delete process.env.PUBLIC_ADENDA_CONTRACT_ID
			else process.env.PUBLIC_ADENDA_CONTRACT_ID = prev
		}
	})

	test("Stellar unavailable blocks pause with 503", async () => {
		const prev = process.env.PUBLIC_ADENDA_CONTRACT_ID
		process.env.PUBLIC_ADENDA_CONTRACT_ID = CONTRACT
		try {
			await withTestDb(async ({ sql }) => {
				const app = createApp(sql, makeFakeAuth(sessions(), sql), {
					fetchSnapshot: async () => null,
				})
				const room = await seedRoom(sql)
				expect(
					(
						await app.request(
							req(`/api/rooms/${room.project_id}/status`, {
								method: "PATCH",
								session: "business",
								body: { status: "paused", reason: "pausa" },
							}),
						)
					).status,
				).toBe(503)
			})
		} finally {
			if (prev === undefined) delete process.env.PUBLIC_ADENDA_CONTRACT_ID
			else process.env.PUBLIC_ADENDA_CONTRACT_ID = prev
		}
	})

	test("paused rooms block initiation, keep reads open", async () => {
		const prev = process.env.PUBLIC_ADENDA_CONTRACT_ID
		process.env.PUBLIC_ADENDA_CONTRACT_ID = CONTRACT
		try {
			await withTestDb(async ({ sql }) => {
				const app = createApp(sql, makeFakeAuth(sessions(), sql), {
					fetchSnapshot: async () => snap([{ id: 1, status: "Released" }]),
				})
				const room = await seedRoom(sql)

				// PUT meta while active reaches role/chain checks (not the pause guard)
				const activePut = await app.request(
					req(`/api/rooms/${room.project_id}/meta`, {
						method: "PUT",
						session: "client",
						body: { client: "X" },
					}),
				)
				expect(activePut.status).toBe(403)

				const paused = await app.request(
					req(`/api/rooms/${room.project_id}/status`, {
						method: "PATCH",
						session: "business",
						body: { status: "paused", reason: "pausa" },
					}),
				)
				expect(paused.status).toBe(200)

				// Mutations blocked with 409, even for business
				for (const call of [
					req(`/api/rooms/${room.project_id}/meta`, {
						method: "PUT",
						session: "business",
						body: { client: "X" },
					}),
					req(`/api/rooms/${room.project_id}/nodes/1`, {
						method: "PUT",
						session: "business",
						body: { title: "X" },
					}),
					req(`/api/rooms/${room.project_id}/nodes/1/disputes`, {
						method: "POST",
						session: "business",
						body: {
							action: "deliver",
							note: "x",
							txHash: "a".repeat(64),
						},
					}),
				]) {
					const res = await app.request(call)
					expect(res.status).toBe(409)
					const guardBody: { error?: string } = await res.json()
					expect(guardBody.error).toMatch(/paused/i)
				}

				// Reads stay open
				expect(
					(
						await app.request(
							req(`/api/rooms/${room.project_id}/bundle`, {
								session: "business",
							}),
						)
					).status,
				).toBe(200)
				expect(
					(
						await app.request(
							req(`/api/rooms/${room.project_id}/deposits`, {
								session: "business",
							}),
						)
					).status,
				).toBe(200)

				// Resume re-opens initiation (guard no longer trips)
				const resumed = await app.request(
					req(`/api/rooms/${room.project_id}/status`, {
						method: "PATCH",
						session: "business",
						body: { status: "active", reason: "sigue" },
					}),
				)
				expect(resumed.status).toBe(200)
				const afterResume = await app.request(
					req(`/api/rooms/${room.project_id}/meta`, {
						method: "PUT",
						session: "business",
						body: { client: "X" },
					}),
				)
				expect(afterResume.status).not.toBe(409)
			})
		} finally {
			if (prev === undefined) delete process.env.PUBLIC_ADENDA_CONTRACT_ID
			else process.env.PUBLIC_ADENDA_CONTRACT_ID = prev
		}
	})
})
