import { describe, expect, test } from "bun:test"
import { Keypair } from "@stellar/stellar-sdk"
import {
	WALLET_HEADER_ACCOUNT,
	WALLET_HEADER_SIGNATURE,
	WALLET_HEADER_TIMESTAMP,
	buildSignPayload,
} from "../auth/wallet"
import { makeTestApp, withTestDb } from "./harness"

function sign(
	keypair: Keypair,
	method: string,
	path: string,
	body: string,
	timestamp: number,
): Record<string, string> {
	const account = keypair.publicKey()
	const payload = buildSignPayload({ account, body, method, path, timestamp })
	return {
		[WALLET_HEADER_ACCOUNT]: account,
		[WALLET_HEADER_SIGNATURE]: Buffer.from(
			keypair.sign(new TextEncoder().encode(payload)),
		).toString("base64"),
		[WALLET_HEADER_TIMESTAMP]: String(timestamp),
	}
}

describe("error-shape contract (real app + real PGlite)", () => {
	test("unknown route → 404 JSON { error: { message } }, no leak", async () => {
		await withTestDb(async (testDb) => {
			const app = makeTestApp(testDb.sql)
			const res = await app.request("/api/does-not-exist")
			expect(res.status).toBe(404)
			const body = (await res.json()) as { error?: { message?: unknown } }
			expect(body.error?.message).toBe("No encontrado.")
		})
	})

	test("zod failure → 400 JSON with Spanish message", async () => {
		await withTestDb(async (testDb) => {
			const app = makeTestApp(testDb.sql)
			const keypair = Keypair.random()
			const now = Math.floor(Date.now() / 1000)
			const path = "/api/projects/1/meta"
			const body = JSON.stringify({ name: "", client: "" })
			const res = await app.request(
				new Request(`http://localhost:3001${path}`, {
					method: "PUT",
					headers: {
						"Content-Type": "application/json",
						...sign(keypair, "PUT", path, body, now),
					},
					body,
				}),
			)
			expect(res.status).toBe(400)
			const payload = (await res.json()) as { error?: { message?: unknown } }
			expect(typeof payload.error?.message).toBe("string")
			expect(String(payload.error?.message).length >= 1).toBe(true)
		})
	})

	test("unknown throw → 500 generic ES message, internals never leak", async () => {
		await withTestDb(async (testDb) => {
			const app = makeTestApp(testDb.sql)
			app.get("/__boom", () => {
				throw new Error("secret-db-password-must-not-leak")
			})
			const res = await app.request("/__boom")
			expect(res.status).toBe(500)
			const text = await res.text()
			expect(text.includes("secret-db-password-must-not-leak")).toBe(false)
			const body = JSON.parse(text) as { error?: { message?: unknown } }
			expect(body.error?.message).toBe("Error interno del servidor.")
		})
	})
})
