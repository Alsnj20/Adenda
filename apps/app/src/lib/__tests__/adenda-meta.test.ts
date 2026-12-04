import { beforeEach, describe, expect, it } from "vitest"
import {
	ANDESTECH_PRESET,
	applyAndesTechPreset,
	asCurrentMetaStore,
	clearAdendaMeta,
	exportProjectBundle,
	getAmendmentMeta,
	getNodeMeta,
	getProjectMeta,
	importProjectBundle,
	isLocalBundleStale,
	isMetaStale,
	localBundleUpdatedAtMs,
	META_CACHE_TTL_MS,
	META_CACHE_VERSION,
	readLocalBundle,
	setAmendmentMeta,
	setNodeMeta,
	setProjectMeta,
} from "../adenda-meta"

describe("adenda-meta", () => {
	beforeEach(() => {
		clearAdendaMeta()
	})

	it("stores and retrieves project, node, and amendment metadata", () => {
		setProjectMeta({
			pid: 7,
			name: "Proyecto Piloto",
			client: "Cliente ACME",
			createdAt: "2026-11-29T00:00:00.000Z",
		})
		setNodeMeta({
			pid: 7,
			nid: 1,
			title: "Hito 1",
			evidenceURIs: ["https://example.com/acta.pdf"],
		})
		setAmendmentMeta({
			pid: 7,
			aid: 1,
			title: "Adenda 1",
			rationale: "Ajuste de alcance",
			createdAt: "2026-11-29T01:00:00.000Z",
		})

		expect(getProjectMeta(7)?.name).toBe("Proyecto Piloto")
		expect(getNodeMeta(7, 1)?.title).toBe("Hito 1")
		expect(getAmendmentMeta(7, 1)?.rationale).toBe("Ajuste de alcance")
	})

	it("exports and imports a project bundle cleanly", () => {
		applyAndesTechPreset(1)
		const json = exportProjectBundle(1)

		clearAdendaMeta()
		expect(getProjectMeta(1)).toBeNull()

		const restored = importProjectBundle(json)
		expect(restored.version).toBe(1)
		expect(restored.project?.name).toBe(ANDESTECH_PRESET.project.name)
		expect(restored.nodes).toHaveLength(4)
		expect(restored.amendments).toHaveLength(1)

		expect(getProjectMeta(1)?.name).toBe("AndesTech — Portal Minero")
		expect(getNodeMeta(1, 1)?.title).toBe("Datos")
		expect(getNodeMeta(1, 2)?.title).toBe("Diseño UI")
		expect(getNodeMeta(1, 3)?.title).toBe("Auditoría")
		expect(getNodeMeta(1, 4)?.title).toBe("Redacción")
		expect(getAmendmentMeta(1, 1)?.rationale).toContain("reportes PDF")
	})

	it("rejects malformed bundle JSON", () => {
		expect(() => importProjectBundle("{bad json")).toThrow()
		expect(() => importProjectBundle(JSON.stringify({ version: 2 }))).toThrow()
	})

	it("stamps entries with updatedAt and honors the TTL", () => {
		setProjectMeta({
			pid: 7,
			name: "Proyecto Piloto",
			client: "Cliente ACME",
			createdAt: "2026-11-29T00:00:00.000Z",
		})
		const stored = getProjectMeta(7)
		expect(stored?.updatedAt).toBeDefined()
		expect(Number.isFinite(Date.parse(stored?.updatedAt ?? ""))).toBe(true)
		expect(isMetaStale(stored?.updatedAt)).toBe(false)
		expect(isMetaStale(undefined)).toBe(true)
		expect(isMetaStale("not-a-date")).toBe(true)
		const expiredAt = Date.now() - META_CACHE_TTL_MS - 1000
		expect(isMetaStale(new Date(expiredAt).toISOString())).toBe(true)
		expect(META_CACHE_TTL_MS).toBe(5 * 60 * 1000)
	})

	it("rejects legacy payloads without the current cache version", () => {
		expect(
			asCurrentMetaStore({ projects: {}, nodes: {}, amendments: {} }),
		).toBeNull()
		expect(
			asCurrentMetaStore({
				version: 1,
				projects: {},
				nodes: {},
				amendments: {},
			}),
		).toBeNull()
		expect(
			asCurrentMetaStore({
				version: 999,
				projects: {},
				nodes: {},
				amendments: {},
			}),
		).toBeNull()
		expect(asCurrentMetaStore(null)).toBeNull()
		const current = asCurrentMetaStore({
			version: META_CACHE_VERSION,
			projects: {},
			nodes: {},
			amendments: {},
		})
		expect(current?.version).toBe(META_CACHE_VERSION)
	})

	it("treats missing bundles as stale and fresh ones as usable", () => {
		expect(isLocalBundleStale(12345)).toBe(true)
		expect(readLocalBundle(12345)).toBeNull()
		setProjectMeta({
			pid: 7,
			name: "Proyecto Piloto",
			client: "Cliente ACME",
			createdAt: "2026-11-29T00:00:00.000Z",
		})
		expect(isLocalBundleStale(7)).toBe(false)
		expect(readLocalBundle(7)?.project?.name).toBe("Proyecto Piloto")
		expect(typeof localBundleUpdatedAtMs(7)).toBe("number")
		expect(localBundleUpdatedAtMs(12345)).toBeUndefined()
	})
})
