import type { SQL } from "bun"

const CURSOR_KEY_PATTERN = /^[a-z0-9:_-]{1,128}$/

interface CursorRow {
	key: string
	last_ledger: number | string
	updated_at: Date | string
}

export async function getCursor(sql: SQL, key: string): Promise<number | null> {
	if (!CURSOR_KEY_PATTERN.test(key)) throw new Error(`Invalid cursor key: ${key}`)
	const rows = (await sql`
		SELECT key, last_ledger, updated_at
		FROM relayer_cursor
		WHERE key = ${key}
	`) as CursorRow[]
	if (!rows[0]) return null
	return typeof rows[0].last_ledger === "number" ? rows[0].last_ledger : Number(rows[0].last_ledger)
}

export async function setCursor(sql: SQL, key: string, ledger: number): Promise<number> {
	if (!CURSOR_KEY_PATTERN.test(key)) throw new Error(`Invalid cursor key: ${key}`)
	if (!Number.isSafeInteger(ledger) || ledger < 0) {
		throw new Error(`Invalid cursor ledger: ${ledger}`)
	}
	const rows = (await sql`
		INSERT INTO relayer_cursor (key, last_ledger)
		VALUES (${key}, ${ledger})
		ON CONFLICT (key) DO UPDATE SET
			last_ledger = GREATEST(relayer_cursor.last_ledger, EXCLUDED.last_ledger),
			updated_at = now()
		RETURNING key, last_ledger, updated_at
	`) as CursorRow[]
	if (!rows[0]) throw new Error(`Failed to persist cursor ${key}`)
	const stored = rows[0].last_ledger
	return typeof stored === "number" ? stored : Number(stored)
}
