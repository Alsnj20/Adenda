import { SQL } from "bun"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { loadEnv } from "../lib/env"

export const DEFAULT_DATABASE_URL =
	"postgres://adenda:adenda@localhost:5439/adenda"

export function createPgPool(databaseUrl?: string): SQL {
	const url = databaseUrl ?? loadEnv().DATABASE_URL
	return new SQL(url)
}

export async function runMigrations(sql: SQL): Promise<void> {
	const migrationPath = resolve(
		import.meta.dir,
		"../../migrations/001_init.sql",
	)
	const raw = readFileSync(migrationPath, "utf8")
	const statements = raw
		.split(";")
		.map((part) => part.trim())
		.filter((part) => part.length > 0)

	for (const stmt of statements) {
		await sql.unsafe(stmt)
	}
}

export function toIso(value: unknown): string {
	if (value instanceof Date) return value.toISOString()
	if (typeof value === "string") return value
	return ""
}
