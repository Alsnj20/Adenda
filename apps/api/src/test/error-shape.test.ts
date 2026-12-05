import { describe, expect, test } from "bun:test"
import { appOrigin } from "../auth"
import {
	type FakeSession,
	makeFakeAuth,
	makeTestApp,
	withTestDb,
} from "./harness"

const sessions = new Map<string, FakeSession>([
	[
		"user",
		{
			id: "u-err",
			email: "user@adenda.test",
			name: "User",
			emailVerified: true,
			sessionId: "s-err",
		},
	],
])

describe("error-shape contract ({ error: string } across 404/400/401/500)", () => {
	test("unknown route returns 404 { error: string }", async () => {
		await withTestDb(async ({ sql }) => {
			const app = makeTestApp(sql, makeFakeAuth(sessions, sql))

			const pub = await app.request("/does-not-exist")
			expect(pub.status).toBe(404)
			const pubBody = (await pub.json()) as { error?: unknown }
			expect(typeof pubBody.error).toBe("string")
			expect(String(pubBody.error).length).toBeGreaterThan(0)

			const authed = await app.request(
				new Request(new URL("/api/does-not-exist", appOrigin), {
					headers: { "x-test-session": "user" },
				}),
			)
			expect(authed.status).toBe(404)
			const authedBody = (await authed.json()) as { error?: unknown }
			expect(typeof authedBody.error).toBe("string")
		})
	})

	test("missing session returns 401 { error: string }", async () => {
		await withTestDb(async ({ sql }) => {
			const app = makeTestApp(sql, makeFakeAuth(sessions, sql))
			const res = await app.request("/api/projects")
			expect(res.status).toBe(401)
			const body = (await res.json()) as { error?: unknown }
			expect(typeof body.error).toBe("string")
			expect(String(body.error).length).toBeGreaterThan(0)
		})
	})

	test("malformed JSON and invalid params return 400 { error: string }", async () => {
		await withTestDb(async ({ sql }) => {
			const app = makeTestApp(sql, makeFakeAuth(sessions, sql))

			const malformed = await app.request(
				new Request(new URL("/api/rooms", appOrigin), {
					method: "POST",
					headers: {
						Origin: appOrigin,
						"Content-Type": "application/json",
						"x-test-session": "user",
					},
					body: "{not-valid-json",
				}),
			)
			expect(malformed.status).toBe(400)
			const malformedBody = (await malformed.json()) as { error?: unknown }
			expect(typeof malformedBody.error).toBe("string")

			const invalid = await app.request(
				new Request(new URL("/api/rooms", appOrigin), {
					method: "POST",
					headers: {
						Origin: appOrigin,
						"Content-Type": "application/json",
						"x-test-session": "user",
					},
					body: JSON.stringify({ name: "" }),
				}),
			)
			expect(invalid.status).toBe(400)
			const invalidBody = (await invalid.json()) as { error?: unknown }
			expect(typeof invalidBody.error).toBe("string")
		})
	})

	test("unhandled throw returns 500 { error: string } without leaking internals or stack", async () => {
		await withTestDb(async ({ sql }) => {
			const app = makeTestApp(sql, makeFakeAuth(sessions, sql))
			app.get("/__boom", () => {
				throw new Error("secret-db-password-must-not-leak")
			})
			const res = await app.request("/__boom")
			expect(res.status).toBe(500)
			const text = await res.text()
			expect(text).not.toContain("secret-db-password-must-not-leak")
			expect(text).not.toContain("error-shape.test.ts")
			const body = JSON.parse(text) as { error?: unknown }
			expect(typeof body.error).toBe("string")
			expect(String(body.error).length).toBeGreaterThan(0)
		})
	})
})
