import type { SQL } from "bun"
import { Hono } from "hono"
import type { AppEnv } from "../http/context"

export function createEventRoutes(sql: SQL): Hono<AppEnv> {
	const app = new Hono<AppEnv>()
	app.get("/api/events/summary", async (c) => {
		const { userId } = c.get("user")
		const [row] = await sql<{ version: string }[]>`
			SELECT md5(COALESCE(string_agg(
				p.project_id::text || ':' || p.status || ':' || COALESCE(p.chain_project_id::text, '') || ':' || p.name || ':' ||
				(SELECT count(*)::text || ':' || COALESCE(max(created_at)::text, '') FROM project_memberships WHERE project_id = p.project_id AND status = 'active') || ':' ||
				(SELECT count(*)::text || ':' || COALESCE(max(created_at)::text, '') FROM project_audit_events WHERE project_id = p.project_id) || ':' ||
				(SELECT count(*)::text || ':' || COALESCE(max(revision)::text, '') || ':' || COALESCE(max(accepted_at)::text, '') FROM project_scope_revisions WHERE project_id = p.project_id) || ':' ||
				(SELECT count(*)::text || ':' || COALESCE(string_agg(status, '' ORDER BY chain_node_id), '') FROM project_deliverables WHERE project_id = p.project_id) || ':' ||
				(SELECT count(*)::text || ':' || COALESCE(string_agg(status, '' ORDER BY event_id), '') FROM bell_deposits WHERE pid = p.chain_project_id),
				',' ORDER BY p.project_id), '')) AS version
			FROM projects p JOIN project_memberships m ON m.project_id = p.project_id
			WHERE m.user_id = ${userId} AND m.status = 'active'`
		return c.json({ version: row!.version })
	})
	return app
}
