import { PGlite } from "@electric-sql/pglite"
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto"
import type { SQL } from "bun"
import { createApp } from "../bootstrap/app"
import { runMigrations } from "../db"
import type { AuthProvider } from "../http/auth-middleware"

type QueryExecutor = {
	query: (
		text: string,
		params?: Array<string | number | boolean | null>,
	) => Promise<{ rows: unknown[] }>
	exec: (text: string) => Promise<unknown>
}

function makeSqlTag(
	executor: QueryExecutor,
	extra?: Record<string, unknown>,
): SQL {
	const tag = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
		let text = ""
		for (let i = 0; i < strings.length; i++) {
			text += strings[i]
			if (i < values.length) text += `$${i + 1}`
		}
		for (const value of values) {
			if (
				value !== null &&
				typeof value !== "string" &&
				typeof value !== "number" &&
				typeof value !== "boolean"
			) {
				throw new Error(
					`[test-harness] unsupported SQL param: ${String(value)}`,
				)
			}
		}
		const result = await executor.query(
			text,
			values as Array<string | number | boolean | null>,
		)
		return result.rows
	}) as unknown as SQL

	const record = tag as unknown as Record<string, unknown>
	record.unsafe = (text: string) => {
		let promise: Promise<unknown[]> | null = null
		const runQuery = () =>
			(promise ??= executor.query(text).then((r) => r.rows))
		return {
			// biome-ignore lint/suspicious/noThenProperty: lazy thenable by design — `then` delegates to the deferred query so `await sql.unsafe()` works like pglite.
			then: (...args: Parameters<Promise<unknown[]>["then"]>) =>
				runQuery().then(...args),
			catch: (...args: Parameters<Promise<unknown[]>["catch"]>) =>
				runQuery().catch(...args),
			finally: (...args: Parameters<Promise<unknown[]>["finally"]>) =>
				runQuery().finally(...args),
			simple: async () => {
				await executor.exec(text)
				return []
			},
		}
	}
	if (extra) Object.assign(record, extra)
	return tag
}

/**
 * Wraps an in-process PGlite instance behind Bun's `SQL` template-tag contract,
 * supporting parameterized queries, `sql.begin(tx)`, `sql.unsafe(text)` and
 * `sql.unsafe(text).simple()` for multi-statement migrations.
 */
export function toTestSql(db: PGlite): SQL {
	return makeSqlTag(db as unknown as QueryExecutor, {
		begin: async <T>(fn: (tx: SQL) => Promise<T>): Promise<T> =>
			db.transaction(async (tx) =>
				fn(makeSqlTag(tx as unknown as QueryExecutor)),
			),
		close: async () => {
			await db.close()
		},
	})
}

export interface TestDb {
	db: PGlite
	sql: SQL
}

export interface FakeSession {
	id: string
	email: string
	name?: string
	emailVerified: boolean
	sessionId: string
}

/** Boots an empty in-process Postgres WITHOUT migrations (for migration tests). */
export async function bootPgliteSql(): Promise<TestDb> {
	const db = new PGlite({ extensions: { pgcrypto } })
	return { db, sql: toTestSql(db) }
}

/** Boots an empty in-process Postgres WITH all migrations (001-005) applied. */
export async function bootTestDb(): Promise<TestDb> {
	const testDb = await bootPgliteSql()
	await runMigrations(testDb.sql)
	return testDb
}

/** Runs `fn` against a fresh migrated PGlite and closes it afterwards. */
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

/**
 * Seeds Better Auth `"user"` and `session` rows for fake sessions so foreign
 * keys such as `wallet_challenges.session_id -> session(id)` hold in PGlite.
 */
export async function seedFakeSessions(
	sql: SQL,
	sessions: Map<string, FakeSession>,
): Promise<void> {
	for (const [token, entry] of sessions) {
		await sql`INSERT INTO "user" (id, name, email, "emailVerified")
			VALUES (${entry.id}, ${entry.name ?? ""}, ${entry.email.toLowerCase()}, ${entry.emailVerified})
			ON CONFLICT (id) DO NOTHING`
		await sql`INSERT INTO session (id, "userId", token, "expiresAt")
			VALUES (${entry.sessionId}, ${entry.id}, ${token}, now() + interval '1 day')
			ON CONFLICT (id) DO NOTHING`
	}
}

/**
 * Hermetic Better Auth replacement reading `x-test-session` header (or
 * `test_session=<token>` cookie) from an in-memory session map.
 */
export function makeFakeAuth(
	sessions: Map<string, FakeSession>,
	sql?: SQL,
): AuthProvider {
	return {
		handler: async () =>
			new Response(JSON.stringify({ ok: true }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			}),
		api: {
			async getSession({ headers }: { headers: Headers }) {
				const token =
					headers.get("x-test-session") ??
					headers.get("cookie")?.match(/(?:^|;\s*)test_session=([^;]+)/)?.[1]
				if (!token) return null
				const entry = sessions.get(token)
				if (!entry) return null
				if (sql) {
					await sql`INSERT INTO "user" (id, name, email, "emailVerified")
						VALUES (${entry.id}, ${entry.name ?? ""}, ${entry.email.toLowerCase()}, ${entry.emailVerified})
						ON CONFLICT (id) DO NOTHING`
					await sql`INSERT INTO session (id, "userId", token, "expiresAt")
						VALUES (${entry.sessionId}, ${entry.id}, ${token}, now() + interval '1 day')
						ON CONFLICT (id) DO NOTHING`
				}
				return {
					user: {
						id: entry.id,
						email: entry.email,
						name: entry.name ?? "",
						emailVerified: entry.emailVerified,
					},
					session: { id: entry.sessionId },
				}
			},
		},
	}
}

/** Builds the integrated Hono app against PGlite with an optional fake AuthProvider. */
export function makeTestApp(sql: SQL, auth?: AuthProvider) {
	return createApp(sql, auth)
}
