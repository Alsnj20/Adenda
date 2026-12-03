import { createContainer } from "../bootstrap/container";
import { runMigrations } from "../db";

export async function migrate(): Promise<void> {
	const container = createContainer();
	try {
		await runMigrations(container.sql);
		console.log("[adenda-api] migrations complete");
	} finally {
		await container.sql.close();
	}
}

if (import.meta.main) {
	await migrate();
	process.exit(0);
}
