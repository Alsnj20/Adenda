import { describe, expect, test } from "bun:test";
import type { SQL } from "bun";
import { createApp } from "../http/routes";

const unusedSql = {} as unknown as SQL;

function postJson(path: string, body: unknown): Request {
	return new Request(`http://localhost:3001${path}`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: typeof body === "string" ? body : JSON.stringify(body),
	});
}

describe("Hono API shell", () => {
	test("unknown route returns 404 JSON without internals", async () => {
		const app = createApp(unusedSql);
		const res = await app.request("/api/does-not-exist");
		expect(res.status).toBe(404);
		const body = (await res.json()) as { error?: { message?: unknown } };
		expect(typeof body.error?.message).toBe("string");
	});

	test("POST dispute with bad action returns 400 with Spanish message", async () => {
		const app = createApp(unusedSql);
		const res = await app.request(
			postJson("/api/projects/1/nodes/1/disputes", {
				actor: "GABC",
				action: "hackear",
				note: "nota",
			}),
		);
		expect(res.status).toBe(400);
		const body = (await res.json()) as { error?: { message?: unknown } };
		expect(typeof body.error?.message).toBe("string");
		expect(String(body.error?.message)).toMatch(/deliver|dispute|resolve/);
	});

	test("PUT meta without body returns 400 JSON", async () => {
		const app = createApp(unusedSql);
		const res = await app.request(
			new Request("http://localhost:3001/api/projects/1/meta", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: "",
			}),
		);
		expect(res.status).toBe(400);
		const body = (await res.json()) as { error?: { message?: unknown } };
		expect(typeof body.error?.message).toBe("string");
	});

	test("GET /api/health returns 200 shape with stubbed pool", async () => {
		const stubSql = (async () => [{ count: 7 }]) as unknown as SQL;
		const app = createApp(stubSql);
		const res = await app.request("/api/health");
		expect(res.status).toBe(200);
		const body = (await res.json()) as { ok?: unknown; db?: unknown; projects?: unknown };
		expect(body.ok).toBe(true);
		expect(body.db).toBe("postgres");
		expect(body.projects).toBe(7);
	});

	test("onError maps unknown throws to 500 without leaking internals", async () => {
		const app = createApp(unusedSql);
		app.get("/__boom", () => {
			throw new Error("secret-db-password-must-not-leak");
		});
		const res = await app.request("/__boom");
		expect(res.status).toBe(500);
		const text = await res.text();
		expect(text).not.toContain("secret-db-password-must-not-leak");
		const body = JSON.parse(text) as { error?: { message?: unknown } };
		expect(typeof body.error?.message).toBe("string");
	});
});
