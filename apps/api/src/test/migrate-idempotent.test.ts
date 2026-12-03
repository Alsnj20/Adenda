import { describe, expect, test } from "bun:test"
import { runMigrations } from "../db"
import { countProjects, upsertProject } from "../db/repo-projects"
import { bootPgliteSql } from "./harness"

describe("migrate entry (real 001_init.sql on PGlite)", () => {
	test("runMigrations twice is idempotent and leaves a writable schema", async () => {
		const testDb = await bootPgliteSql()
		try {
			await runMigrations(testDb.sql)
			await runMigrations(testDb.sql)

			const project = await upsertProject(testDb.sql, {
				pid: 9001,
				name: "Idempotencia",
				client: "QA",
			})
			expect(project.pid).toBe(9001)
			expect(project.metaHash).toMatch(/^[0-9a-f]{64}$/)
			expect(await countProjects(testDb.sql)).toBe(1)

			await runMigrations(testDb.sql)
			expect(await countProjects(testDb.sql)).toBe(1)
		} finally {
			await testDb.sql.close()
		}
	})
})
