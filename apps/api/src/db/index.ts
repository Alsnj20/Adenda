import { readdir } from "node:fs/promises"
import { resolve } from "node:path"
import { SQL } from "bun"
import { loadEnv } from "../lib/env"

export const DEFAULT_DATABASE_URL =
	"postgres://adenda:adenda@localhost:5439/adenda"

export function createPgPool(databaseUrl?: string): SQL {
	const url = databaseUrl ?? loadEnv().DATABASE_URL
	return new SQL(url)
}

export async function runMigrations(sql: SQL): Promise<void> {
	const directory = resolve(import.meta.dir, "../../migrations")
	const migrations = (await readdir(directory))
		.filter((name) => /^\d+_[a-z0-9_]+\.sql$/.test(name))
		.sort()
	await sql.begin(async (tx) => {
		await tx`SELECT pg_advisory_xact_lock(577640028)`
		await tx`CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`
		for (const name of migrations) {
			const [version] = name.split("_")
			const applied =
				await tx`SELECT 1 FROM schema_migrations WHERE version = ${version}`
			if (applied.length) continue
			const source = await Bun.file(resolve(directory, name)).text()
			await tx.unsafe(source).simple()
			await tx`INSERT INTO schema_migrations (version) VALUES (${version})`
		}
	})
}

export function toIso(value: unknown): string {
	if (value instanceof Date) return value.toISOString()
	if (typeof value === "string") return value
	return ""
}
