import { createPgPool, runMigrations } from "./db"
import { startBellIndexer } from "./bell-indexer"
import { countProjects } from "./repo-projects"
import { createApp } from "./routes"

export { createApp } from "./routes"

if (import.meta.main) {
	const sql = createPgPool()
	await runMigrations(sql)
	startBellIndexer(sql)
	const app = createApp(sql)
	const port = Number(process.env.PORT || 3001)
	const server = Bun.serve({
		port,
		fetch: app.fetch,
	})
	const projects = await countProjects(sql)
	console.log(`[adenda-api] listening on http://localhost:${server.port} (postgres projects: ${projects})`)
}
