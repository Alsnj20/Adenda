import type { SQL } from "bun"
import { Hono } from "hono"
import type { AuthProvider } from "../http/auth-middleware"
import { sha256Hex } from "../lib/hash"

export function createPublicRoutes(sql: SQL, auth: AuthProvider): Hono {
	const app = new Hono()

	app.all("/api/auth/*", (c) => auth.handler(c.req.raw))

	app.get("/api/health", async (c) => {
		await sql`SELECT 1`
		return c.json({ ok: true, db: "postgres" })
	})

	app.get("/api/invitations/preview", async (c) => {
		const token = c.req.query("token") ?? ""
		const [invite] = await sql<{ email: string }[]>`
			SELECT email FROM project_invitations
			WHERE token_hash = ${sha256Hex(token)}
				AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()`
		return invite
			? c.json(invite)
			: c.json({ error: "Invitation expired or invalid" }, 410)
	})

	return app
}
