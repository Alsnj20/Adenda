import { PGlite } from "@electric-sql/pglite"
import type { SQL } from "bun"
import { buildApp } from "../bootstrap/app"
import type { Container } from "../bootstrap/container"
import type { ApiEnv } from "../lib/env"
import { runMigrations } from "../db"
import { FakeRpcPort } from "../ports/rpc"

/**
 * Hermetic test harness: in-process PGlite (real SQL, real migrations, no
 * docker, no network) behind the same bun `SQL` template-tag shape the repos
 * expect, plus the REAL Hono app via `buildApp` (auth middleware, onError
 * mapper, notFound handler all wired as in production).
 *
 * PGlite speaks the Postgres wire format, so the bun-style tagged template
 * `${...}` interpolation maps 1:1 onto `$n` parameters. Only scalar params
 * are used by the repos (JSON is pre-stringified), which keeps the adapter
 * exact. Anything outside that contract fails loudly instead of coercing.
 */
function toTestSql(db: PGlite): SQL {
	const tag = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
		let text = ""
		for (let i = 0; i < strings.length; i++) {
			text += strings[i]
			if (i < values.length) text += `$${i + 1}`
		}
		for (const value of values) {
			if (value === undefined || typeof value === "object") {
				throw new Error(
					`[test-harness] unsupported SQL param: ${String(value)}`,
				)
			}
		}
		const result = await db.query(
			text,
			values as Array<string | number | boolean | null>,
		)
		return result.rows
	}) as unknown as SQL
	const record = tag as unknown as Record<string, unknown>
	record.unsafe = async (text: string) => {
		const result = await db.query(text)
		return result.rows
	}
	record.close = async () => {
		await db.close()
	}
	return tag
}

export interface TestDb {
	db: PGlite
	sql: SQL
}

/** Boots an empty in-process Postgres WITHOUT migrations (for migrate tests). */
export async function bootPgliteSql(): Promise<TestDb> {
	const db = new PGlite()
	return { db, sql: toTestSql(db) }
}

/** Boots an empty in-process Postgres WITH the real 001_init.sql applied. */
export async function bootTestDb(): Promise<TestDb> {
	const testDb = await bootPgliteSql()
	await runMigrations(testDb.sql)
	return testDb
}

const TRUNCATE_TABLES = [
	"dispute_logs",
	"bell_deposits",
	"nodes_meta",
	"amendments_meta",
	"projects_meta",
	"relayer_cursor",
]

/** Empties every app table (FK-safe via CASCADE); keeps the schema. */
export async function truncateAll(sql: SQL): Promise<void> {
	for (const table of TRUNCATE_TABLES) {
		await sql.unsafe(`TRUNCATE ${table} RESTART IDENTITY CASCADE`)
	}
}

export function testEnv(): ApiEnv {
	return {
		DATABASE_URL: "pglite://memory",
		PORT: 3001,
		CORS_ORIGIN: "*",
		STELLAR_RPC_URL: "http://127.0.0.1:0",
		NETWORK_PASSPHRASE: "Test SDF Network ; September 2015",
		ADENDA_CONTRACT_ID: "",
	}
}

/**
 * Builds the REAL Hono app (same `buildApp` production uses) against PGlite,
 * with a deterministic FakeRpcPort. No StellarRpcPort is ever constructed
 * here — hermetic by construction, no network access.
 */

/**
 * Runs `fn` against a fresh migrated PGlite and closes it afterwards.
 * (Used instead of `beforeEach`/`afterEach`, which this repo's bun-types
 * version does not declare.)
 */
export async function withTestDb<T>(
	fn: (testDb: TestDb) => Promise<T>,
): Promise<T> {
	const testDb = await bootTestDb()
	try {
		return await fn(testDb)
	} finally {
		await testDb.sql.close()
	}
}
export function makeTestApp(sql: SQL, rpc: FakeRpcPort = new FakeRpcPort()) {
	const container: Container = { sql, rpc, env: testEnv() }
	return buildApp(container)
}
