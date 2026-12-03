import { beforeEach, describe, expect, it } from "vitest"
import {
	ANDESTECH_PRESET,
	applyAndesTechPreset,
	clearAdendaMeta,
	exportProjectBundle,
	getAmendmentMeta,
	getNodeMeta,
	getProjectMeta,
	importProjectBundle,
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
})
