import { describe, expect, test } from "bun:test"
import { resolve } from "node:path"
import { runMigrations } from "../db"
import { countProjects, upsertProject } from "../db/repo-projects"
import { bootPgliteSql } from "./harness"

const MIGRATIONS_DIR = resolve(import.meta.dir, "../../migrations")

describe("migrations 001-011 on PGlite", () => {
	test("empty DB applies 001-011 cleanly and re-running is idempotent", async () => {
		const { sql } = await bootPgliteSql()
		try {
			await runMigrations(sql)
			const applied = await sql<{ version: string }[]>`
				SELECT version FROM schema_migrations ORDER BY version`
			expect(applied.map((r) => r.version)).toEqual([
				"001",
				"002",
				"003",
				"004",
				"005",
				"006",
				"007",
				"008",
				"009",
				"010",
				"011",
			])

			await runMigrations(sql)
			const after = await sql<{ version: string }[]>`
				SELECT version FROM schema_migrations ORDER BY version`
			expect(after.map((r) => r.version)).toEqual([
				"001",
				"002",
				"003",
				"004",
				"005",
				"006",
				"007",
				"008",
				"009",
				"010",
				"011",
			])
		} finally {
			await sql.close()
		}
	}, 15_000)

	test("upgrade from 001-only DB preserves existing rows and backfills bell_deposits.event_id", async () => {
		const { sql } = await bootPgliteSql()
		try {
			const sql001 = await Bun.file(
				resolve(MIGRATIONS_DIR, "001_init.sql"),
			).text()
			await sql.unsafe(sql001).simple()

			await upsertProject(sql, {
				pid: 101,
				name: "Legacy Project",
				client: "Legacy Client",
			})
			await sql`INSERT INTO bell_deposits (tx_hash, ledger, pid, aid, mux_id, sender, amount_stroops, status)
				VALUES ('legacy_tx_hash_001', 500, 101, 0, '433791696896', 'GSENDER', 1000000, 'detected')`

			await runMigrations(sql)

			expect(await countProjects(sql)).toBe(1)
			const [deposit] = await sql<
				{
					tx_hash: string
					event_id: string
					network: string
					contract_id: string
					verified: boolean
				}[]
			>`SELECT tx_hash, event_id, network, contract_id, verified FROM bell_deposits WHERE tx_hash = 'legacy_tx_hash_001'`
			expect(deposit).toEqual({
				tx_hash: "legacy_tx_hash_001",
				event_id: "legacy_tx_hash_001",
				network: "testnet",
				contract_id: "legacy",
				verified: false,
			})
		} finally {
			await sql.close()
		}
	}, 15_000)

	test("re-running runMigrations on migrated 001-006 DB preserves rooms, metadata, and deposits", async () => {
		const { sql } = await bootPgliteSql()
		try {
			await runMigrations(sql)

			const [user] = await sql<{ user_id: string }[]>`
				INSERT INTO app_users (auth_user_id, email, display_name)
				VALUES ('auth-u1', 'biz@adenda.test', 'Biz') RETURNING user_id`
			const [room] = await sql<{ project_id: string; metadata_pid: string }[]>`
				INSERT INTO projects (name, business_user_id)
				VALUES ('Preserved Room', ${user?.user_id}) RETURNING project_id, metadata_pid::text`
			expect(Number(room?.metadata_pid)).toBeLessThan(0)

			await upsertProject(sql, {
				pid: Number(room?.metadata_pid),
				name: "Preserved Room",
				client: "Client",
			})
			await sql`INSERT INTO bell_deposits
				(network, contract_id, event_id, tx_hash, transaction_hash, ledger, pid, aid, mux_id, sender, amount_stroops, verified, receipt_id, status)
				VALUES ('testnet', 'CTEST', 'evt-1', 'tx-1', 'tx-1', 1000, 1, 0, '4294967296', 'GSENDER', 5000, true, ${"a".repeat(64)}, 'detected')`

			await runMigrations(sql)

			const rooms = await sql<
				{ project_id: string }[]
			>`SELECT project_id FROM projects`
			expect(rooms).toHaveLength(1)
			expect(rooms[0]?.project_id).toBe(room?.project_id)
			expect(await countProjects(sql)).toBe(1)
			const deposits = await sql<
				{ event_id: string }[]
			>`SELECT event_id FROM bell_deposits`
			expect(deposits.map((d) => d.event_id)).toEqual(["evt-1"])
		} finally {
			await sql.close()
		}
	}, 15_000)
})
