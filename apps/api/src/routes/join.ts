import type { SQL } from "bun"
import { Hono } from "hono"
import { type AppEnv, readJsonBody } from "../http/context"

type Member = { role: string }

export function createJoinPreviewRoutes(sql: SQL): Hono {
	const app = new Hono()
	app.get("/api/join/:code/preview", async (c) => {
		const [project] = await sql<
			{ project_id: string; name: string; status: string }[]
		>`
			SELECT project_id, name, status FROM projects WHERE join_code = ${c.req.param("code")}`
		if (!project) return c.json({ error: "Not found" }, 404)
		const members = await sql<Member[]>`
			SELECT role FROM project_memberships WHERE project_id = ${project.project_id} AND status = 'active' ORDER BY role`
		const taken = (role: string) => members.some((m) => m.role === role)
		return c.json({
			projectId: project.project_id,
			name: project.name,
			status: project.status,
			takenRoles: { client: taken("client"), arbiter: taken("arbiter") },
			members,
		})
	})
	return app
}

export function createJoinAcceptRoutes(sql: SQL): Hono<AppEnv> {
	const app = new Hono<AppEnv>()
	app.post("/api/join/:code/accept", async (c) => {
		const user = c.get("user")
		const { role } = await readJsonBody(c, true)
		if (role !== "client" && role !== "provider" && role !== "arbiter")
			return c.json({ error: "Invalid role" }, 400)
		const result = await sql.begin(async (tx) => {
			const [project] = await tx<{ project_id: string; status: string }[]>`
				SELECT project_id, status FROM projects WHERE join_code = ${c.req.param("code")} FOR UPDATE`
			if (!project) return { status: 404, error: "Not found" } as const
			const id = project.project_id
			const [existing] = await tx<{ role: string; status: string }[]>`
				SELECT role, status FROM project_memberships WHERE project_id = ${id} AND user_id = ${user.userId}`
			if (existing?.status === "active" && existing.role === role)
				return { status: 200, projectId: id } as const
			if (project.status !== "draft")
				return { status: 409, error: "Room is no longer a draft" } as const
			if (existing)
				return {
					status: 409,
					error: "You already have a role in this room",
				} as const
			if (role !== "provider") {
				const [occupant] = await tx<{ user_id: string }[]>`
					SELECT user_id FROM project_memberships WHERE project_id = ${id} AND role = ${role} AND status = 'active'`
				if (occupant)
					return { status: 409, error: "This role is already taken" } as const
			}
			await tx`INSERT INTO project_memberships (project_id, user_id, role) VALUES (${id}, ${user.userId}, ${role})`
			if (role === "arbiter")
				await tx`UPDATE projects SET arbiter_user_id = ${user.userId} WHERE project_id = ${id}`
			await tx`INSERT INTO project_audit_events (project_id, actor_user_id, event_type, details)
				VALUES (${id}, ${user.userId}, 'member_joined', ${JSON.stringify({ role })}::text::jsonb)`
			return { status: 200, projectId: id } as const
		})
		if ("error" in result) return c.json({ error: result.error }, result.status)
		return c.json({ projectId: result.projectId, role })
	})
	return app
}
