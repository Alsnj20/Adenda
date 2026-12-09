import type { SQL } from "bun"
import type { Context } from "hono"
import { appOrigin, sendMail } from "../auth"
import { type AppEnv, str } from "../http/context"

export async function shareLink(
	sql: SQL,
	c: Context<AppEnv>,
	projectId: string,
	input: Record<string, unknown>,
) {
	const email = str(input.email).toLowerCase()
	const rawRole = input.role
	const hasRole = rawRole !== undefined && rawRole !== null && rawRole !== ""
	const hint =
		rawRole === "client" || rawRole === "provider" || rawRole === "arbiter"
			? rawRole
			: null
	if (
		!/^[^@\s]+@[^@\s]+$/.test(email) ||
		email.length > 254 ||
		(hasRole && !hint)
	) {
		return c.json({ error: "Valid email is required" }, 400)
	}
	const [project] = await sql<{ join_code: string; name: string }[]>`
		SELECT join_code, name FROM projects WHERE project_id = ${projectId}`
	const link = `${appOrigin}/join/${project!.join_code}${hint ? `?role=${hint}` : ""}`
	try {
		await sendMail(
			email,
			"Te invitaron a una sala en Adenda",
			`Te invitaron a la sala "${project!.name}". Abre este enlace para unirte: ${link}`,
		)
	} catch {
		return c.json({ error: "Email delivery failed. Try again." }, 503)
	}
	return c.json({ sent: true })
}
