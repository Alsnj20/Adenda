import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	clearAdendaMeta,
	getNodeMeta,
	getProjectMeta,
	readLocalBundle,
	setProjectMeta,
} from "../adenda-meta"
import { clearRoomCache, fetchRoomBundle } from "../rooms-client"

const realFetch = globalThis.fetch

function stubFetch(handler: (url: string) => unknown): void {
	const fake = async (input: string | URL | Request): Promise<unknown> =>
		handler(String(input))
	globalThis.fetch = fake as unknown as typeof fetch
}

describe("rooms-client metas cache", () => {
	beforeEach(() => {
		clearAdendaMeta()
		clearRoomCache()
	})

	afterEach(() => {
		globalThis.fetch = realFetch
		clearRoomCache()
	})

	it("returns null on fetch failure while local cache keeps data", async () => {
		setProjectMeta({
			pid: 99,
			name: "Local",
			client: "ACME",
			createdAt: "2026-11-29T00:00:00.000Z",
		})
		stubFetch(() => {
			throw new Error("offline")
		})
		await expect(fetchRoomBundle(99)).resolves.toBeNull()
		// Offline fallback: the stale local copy is still available.
		expect(readLocalBundle(99)?.project?.name).toBe("Local")
	})

	it("server payload overwrites local entries on read", async () => {
		setProjectMeta({
			pid: 42,
			name: "Viejo",
			client: "Viejo",
			createdAt: "2026-11-29T00:00:00.000Z",
		})
		const serverProject = {
			pid: 42,
			name: "Nuevo",
			client: "Nuevo",
			description: "Desde el servidor",
			createdAt: "2026-12-01T00:00:00.000Z",
		}
		const serverNodes = [{ pid: 42, nid: 1, title: "Hito servidor" }]
		stubFetch((url) => {
			if (url.includes("/bundle")) {
				return {
					ok: true,
					json: async () => ({
						version: 1,
						project: serverProject,
						nodes: serverNodes,
						amendments: [],
						disputes: [],
					}),
				}
			}
			return {
				ok: true,
				json: async () => ({
					projects: [
						{
							project_id: "room-1",
							chain_project_id: "42",
							name: "Nuevo",
							contract_id: null,
							status: "active",
							created_at: "2026-12-01T00:00:00.000Z",
							role: null,
						},
					],
				}),
			}
		})
		const bundle = await fetchRoomBundle(42)
		expect(bundle?.project?.name).toBe("Nuevo")
		expect(getProjectMeta(42)?.name).toBe("Nuevo")
		expect(getNodeMeta(42, 1)?.title).toBe("Hito servidor")
	})
})
