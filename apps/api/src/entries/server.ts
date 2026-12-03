import { buildApp } from "../bootstrap/app";
import { createContainer } from "../bootstrap/container";
import { countProjects } from "../db/repo-projects";

export async function boot() {
	const container = createContainer();
	// Fail fast: never serve traffic without a healthy database.
	await container.sql`SELECT 1`;
	const app = buildApp(container);
	const server = Bun.serve({ port: container.env.PORT, fetch: app.fetch });
	const projects = await countProjects(container.sql);
	console.log(`[adenda-api] listening on http://localhost:${server.port} (postgres projects: ${projects})`);
	return { container, server };
}

if (import.meta.main) {
	await boot();
}
