import { describe, expect, test } from "bun:test"
import { Keypair } from "@stellar/stellar-sdk"
import { upsertNode } from "../db/repo-nodes"
import { upsertProject } from "../db/repo-projects"
import { listDisputes } from "../db/repo-disputes"
import {
	WALLET_HEADER_ACCOUNT,
	WALLET_HEADER_SIGNATURE,
	WALLET_HEADER_TIMESTAMP,
	buildSignPayload,
} from "../auth/wallet"
import { makeTestApp, withTestDb } from "./harness"

const PID = 424201
const NID = 7
const PATH = `/api/projects/${PID}/nodes/${NID}/disputes`

function signedHeaders(
	keypair: Keypair,
	account: string,
	method: string,
	path: string,
	body: string,
	timestamp: number,
): Record<string, string> {
	const payload = buildSignPayload({ account, body, method, path, timestamp })
	const signature = Buffer.from(
		keypair.sign(new TextEncoder().encode(payload)),
	).toString("base64")
	return {
		[WALLET_HEADER_ACCOUNT]: account,
		[WALLET_HEADER_SIGNATURE]: signature,
		[WALLET_HEADER_TIMESTAMP]: String(timestamp),
	}
}

function disputeRequest(
	body: string,
	headers: Record<string, string>,
): Request {
	return new Request(`http://localhost:3001${PATH}`, {
		method: "POST",
		headers: { "Content-Type": "application/json", ...headers },
		body,
	})
}

async function errorMessage(res: Response): Promise<string> {
	const body = (await res.json()) as { error?: { message?: unknown } }
	expect(typeof body.error?.message).toBe("string")
	return String(body.error?.message)
}

describe("wallet auth matrix (real app + real PGlite)", () => {
	test("POST dispute without headers → 401 ES, nothing persisted", async () => {
		await withTestDb(async (testDb) => {
			await upsertProject(testDb.sql, {
				pid: PID,
				name: "Auth Matrix",
				client: "QA",
			})
			await upsertNode(testDb.sql, { pid: PID, nid: NID, title: "Nodo 7" })
			const app = makeTestApp(testDb.sql)
			const body = JSON.stringify({
				actor: "G X",
				action: "dispute",
				note: "hola",
			})
			const res = await app.request(disputeRequest(body, {}))
			expect(res.status).toBe(401)
			expect(await errorMessage(res)).toMatch(/cabeceras|wallet/i)
			expect(await listDisputes(testDb.sql, PID)).toHaveLength(0)
		})
	})

	test("POST dispute with bad signature → 401", async () => {
		await withTestDb(async (testDb) => {
			await upsertProject(testDb.sql, {
				pid: PID,
				name: "Auth Matrix",
				client: "QA",
			})
			await upsertNode(testDb.sql, { pid: PID, nid: NID, title: "Nodo 7" })
			const app = makeTestApp(testDb.sql)
			const keypair = Keypair.random()
			const other = Keypair.random()
			const now = Math.floor(Date.now() / 1000)
			const body = JSON.stringify({
				actor: keypair.publicKey(),
				action: "dispute",
				note: "hola",
			})
			const res = await app.request(
				disputeRequest(
					body,
					signedHeaders(other, keypair.publicKey(), "POST", PATH, body, now),
				),
			)
			expect(res.status).toBe(401)
			expect(await errorMessage(res)).toMatch(/firma/i)
			expect(await listDisputes(testDb.sql, PID)).toHaveLength(0)
		})
	})

	test("POST dispute with stale timestamp → 401", async () => {
		await withTestDb(async (testDb) => {
			await upsertProject(testDb.sql, {
				pid: PID,
				name: "Auth Matrix",
				client: "QA",
			})
			await upsertNode(testDb.sql, { pid: PID, nid: NID, title: "Nodo 7" })
			const app = makeTestApp(testDb.sql)
			const keypair = Keypair.random()
			const now = Math.floor(Date.now() / 1000)
			const body = JSON.stringify({
				actor: keypair.publicKey(),
				action: "dispute",
				note: "hola",
			})
			const res = await app.request(
				disputeRequest(
					body,
					signedHeaders(
						keypair,
						keypair.publicKey(),
						"POST",
						PATH,
						body,
						now - 600,
					),
				),
			)
			expect(res.status).toBe(401)
			expect(await errorMessage(res)).toMatch(/expirada|timestamp/i)
			expect(await listDisputes(testDb.sql, PID)).toHaveLength(0)
		})
	})

	test("POST dispute with valid generated keypair → 201 and actor persisted", async () => {
		await withTestDb(async (testDb) => {
			await upsertProject(testDb.sql, {
				pid: PID,
				name: "Auth Matrix",
				client: "QA",
			})
			await upsertNode(testDb.sql, { pid: PID, nid: NID, title: "Nodo 7" })
			const app = makeTestApp(testDb.sql)
			const keypair = Keypair.random()
			const account = keypair.publicKey()
			const now = Math.floor(Date.now() / 1000)
			const body = JSON.stringify({
				actor: account,
				action: "dispute",
				note: "Acta firmada.",
			})
			const res = await app.request(
				disputeRequest(
					body,
					signedHeaders(keypair, account, "POST", PATH, body, now),
				),
			)
			expect(res.status).toBe(201)
			const created = (await res.json()) as {
				ok: boolean
				dispute: { actor: string }
			}
			expect(created.ok).toBe(true)
			expect(created.dispute.actor).toBe(account)
			const rows = await listDisputes(testDb.sql, PID)
			expect(rows).toHaveLength(1)
			expect(rows[0]?.actor).toBe(account)
		})
	})

	test("GET stays public without wallet headers", async () => {
		await withTestDb(async (testDb) => {
			await upsertProject(testDb.sql, {
				pid: PID,
				name: "Auth Matrix",
				client: "QA",
			})
			const app = makeTestApp(testDb.sql)
			const res = await app.request("/api/health")
			expect(res.status).toBe(200)
			const health = (await res.json()) as { ok: boolean; projects: number }
			expect(health.ok).toBe(true)
			expect(health.projects).toBe(1)
		})
	})
})
