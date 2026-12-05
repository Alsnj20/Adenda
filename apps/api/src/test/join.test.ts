import { describe, expect, test } from "bun:test"
import { appOrigin } from "../auth"
import { makeFakeAuth, makeTestApp, withTestDb, type FakeSession } from "./harness"

const names = ["admin", "business", "client", "client2", "provider", "provider2", "arbiter"]
const sessions = (): Map<string, FakeSession> =>
	new Map(names.map((n) => [n, { id: `u-${n}`, email: `${n}@adenda.test`, name: n, emailVerified: true, sessionId: `s-${n}` }]))

function req(path: string, session?: string, body?: unknown, method?: string): Request {
	const headers: Record<string, string> = { Origin: appOrigin }
	if (session) headers["x-test-session"] = session
	if (body !== undefined) headers["Content-Type"] = "application/json"
	return new Request(new URL(path, appOrigin), {
		method: method ?? (body !== undefined ? "POST" : "GET"),
		headers,
		body: body !== undefined ? JSON.stringify(body) : undefined,
	})
}

describe("join links and live summary", () => {
	test("admin room, join flow, summary", async () => {
		await withTestDb(async ({ sql }) => {
			const app = makeTestApp(sql, makeFakeAuth(sessions(), sql))
			const call = async (path: string, session?: string, body?: unknown) => app.request(req(path, session, body))

			expect(await (await call("/api/business-applications", "admin")).json()).toEqual({ status: "approved" })
			expect(await (await call("/api/business-applications", "business")).json()).toEqual({ status: null })
			expect((await call("/api/rooms", "business", { name: "Nope" })).status).toBe(403)
			const created = await call("/api/rooms", "admin", { name: "Sala" })
			expect(created.status).toBe(201)
			const { projectId } = (await created.json()) as { projectId: string }
			const view = (await (await call(`/api/rooms/${projectId}`, "admin")).json()) as { joinCode: string }
			const code = view.joinCode
			expect(code.length).toBeGreaterThanOrEqual(8)

			const preview = await call(`/api/join/${code}/preview`)
			expect(preview.status).toBe(200)
			expect(await preview.json()).toMatchObject({ projectId, name: "Sala", status: "draft", takenRoles: { client: false, arbiter: false } })
			expect((await call("/api/join/nope/preview")).status).toBe(404)
			expect((await call(`/api/join/${code}/accept`, undefined, { role: "client" })).status).toBe(401)

			const before = ((await (await call("/api/events/summary", "client")).json()) as { version: string }).version
			const accept = (s: string, role: string) => call(`/api/join/${code}/accept`, s, { role })
			const ok = await accept("client", "client")
			expect(await ok.json()).toEqual({ projectId, role: "client" })
			expect((await accept("client", "client")).status).toBe(200)
			expect((await accept("client2", "client")).status).toBe(409)
			expect((await accept("provider", "provider")).status).toBe(200)
			expect((await accept("provider2", "provider")).status).toBe(200)
			expect((await accept("arbiter", "arbiter")).status).toBe(200)
			const [proj] = await sql<{ arbiter_user_id: string | null }[]>`SELECT arbiter_user_id FROM projects WHERE project_id = ${projectId}`
			expect(proj?.arbiter_user_id).toBeTruthy()
			expect((await accept("business", "business")).status).toBe(400)
			const after = ((await (await call("/api/events/summary", "client")).json()) as { version: string }).version
			expect(after).not.toBe(before)
			const taken = (await (await call(`/api/join/${code}/preview`)).json()) as { takenRoles: unknown }
			expect(taken.takenRoles).toEqual({ client: true, arbiter: true })

			const shared = await call(`/api/rooms/${projectId}/share-link`, "client", { email: "x@y.test" })
			expect(shared.status).toBe(403)
		})
	})
})
