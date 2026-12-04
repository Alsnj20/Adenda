import { describe, expect, test } from "bun:test"
import { withTestDb } from "../test/harness"
import {
	normalizeSeedEmail,
	ROOM_SEED_CONTRACT,
	ROOM_SEED_USERS,
	seedRooms,
} from "./seed"

const COUNT_TABLES = [
	'"user"',
	"app_users",
	"business_accounts",
	"projects",
	"projects_meta",
	"nodes_meta",
	"project_memberships",
	"project_audit_events",
	"dispute_logs",
	"bell_deposits",
] as const

async function snapshot(
	sql: Parameters<typeof seedRooms>[0],
): Promise<Record<string, number>> {
	const out: Record<string, number> = {}
	for (const table of COUNT_TABLES) {
		const rows = await sql.unsafe(`SELECT COUNT(*)::int AS n FROM ${table}`)
		out[table] = Number((rows[0] as { n?: number } | undefined)?.n ?? 0)
	}
	return out
}

describe("rooms seed", () => {
	test("normalizeSeedEmail accepts demo emails and rejects garbage", () => {
		for (const demo of ROOM_SEED_USERS) {
			expect(normalizeSeedEmail(demo.email)).toBe(demo.email)
		}
		expect(normalizeSeedEmail("  NEGOCIO@adenda.local ")).toBe(
			"negocio@adenda.local",
		)
		expect(normalizeSeedEmail("not-an-email")).toBeNull()
		expect(normalizeSeedEmail("a@b")).toBeNull()
		expect(normalizeSeedEmail("")).toBeNull()
		expect(normalizeSeedEmail(null)).toBeNull()
		expect(normalizeSeedEmail(42)).toBeNull()
	})

	test("second run creates nothing new and keeps roles/statuses", async () => {
		await withTestDb(async ({ sql }) => {
			const first = await seedRooms(sql)
			const createdFirst = Object.values(first.created).reduce(
				(a, b) => a + b,
				0,
			)
			expect(createdFirst).toBeGreaterThan(0)
			const afterFirst = await snapshot(sql)

			const second = await seedRooms(sql)
			const createdSecond = Object.values(second.created).reduce(
				(a, b) => a + b,
				0,
			)
			expect(createdSecond).toBe(0)
			const afterSecond = await snapshot(sql)
			expect(afterSecond).toEqual(afterFirst)

			const memberships = await sql<
				{ role: string; status: string; email: string }[]
			>`
				SELECT m.role, m.status, u.email FROM project_memberships m
				JOIN app_users u ON u.user_id = m.user_id
				JOIN projects p ON p.project_id = m.project_id
				WHERE p.contract_id = ${ROOM_SEED_CONTRACT} AND p.chain_project_id = 1`
			expect(memberships).toHaveLength(4)
			const byRole = new Map(memberships.map((m) => [m.role, m]))
			for (const demo of ROOM_SEED_USERS) {
				const row = byRole.get(demo.role)
				expect(row?.status).toBe("active")
				expect(row?.email).toBe(demo.email)
			}

			const biz = await sql<{ status: string }[]>`
				SELECT b.status FROM business_accounts b
				JOIN app_users u ON u.user_id = b.user_id
				WHERE u.email = ${ROOM_SEED_USERS[0]?.email}`
			expect(biz[0]?.status).toBe("approved")

			const room = await sql<{ status: string }[]>`
				SELECT status FROM projects
				WHERE contract_id = ${ROOM_SEED_CONTRACT} AND chain_project_id = 1`
			expect(room[0]?.status).toBe("active")
		})
	})
})
