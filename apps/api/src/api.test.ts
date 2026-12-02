import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { createDb, type AdendaDb } from "./db"
import { createApp } from "./server"

let db: AdendaDb
let app: ReturnType<typeof createApp>

beforeEach(() => {
	db = createDb(":memory:")
	app = createApp(db)
})

afterEach(() => {
	db.close()
})

describe("Adenda SQLite API", () => {
	test("auto-seeds the 4 canonical demo projects on startup", async () => {
		const healthRes = await app.fetch(new Request("http://localhost:3001/api/health"))
		expect(healthRes.status).toBe(200)
		const health = (await healthRes.json()) as {
			ok: boolean
			db: string
			projects: number
		}
		expect(health).toEqual({ ok: true, db: "sqlite", projects: 4 })

		const listRes = await app.fetch(new Request("http://localhost:3001/api/projects"))
		expect(listRes.status).toBe(200)
		const { projects } = (await listRes.json()) as {
			projects: Array<{ pid: number; name: string; client: string }>
		}
		expect(projects).toHaveLength(4)
		expect(projects[0]?.name).toBe("AndesTech — Portal Minero")
		expect(projects[1]?.name).toBe("SolarGrid — Parque Fotovoltaico Atacama")
		expect(projects[2]?.name).toBe("BioLab — Plataforma Genómica")
		expect(projects[3]?.name).toBe("AgroChain — Trazabilidad Café")

		// Verify project #1 bundle includes its 4 seeded nodes and 1 amendment
		const bundleRes = await app.fetch(
			new Request("http://localhost:3001/api/projects/1/bundle"),
		)
		expect(bundleRes.status).toBe(200)
		const bundle = (await bundleRes.json()) as {
			version: number
			project: { name: string }
			nodes: Array<{ nid: number; title: string }>
			amendments: Array<{ aid: number; title: string }>
			disputes: unknown[]
		}
		expect(bundle.version).toBe(1)
		expect(bundle.project.name).toBe("AndesTech — Portal Minero")
		expect(bundle.nodes).toHaveLength(4)
		expect(bundle.nodes[1]?.title).toBe("Diseño UI")
		expect(bundle.amendments).toHaveLength(1)
		expect(bundle.disputes).toEqual([])
	})

	test("supports CRUD upserts for project meta, nodes, amendments, and dispute logs", async () => {
		// Upsert project #5
		const metaRes = await app.fetch(
			new Request("http://localhost:3001/api/projects/5/meta", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					name: "Cordillera — Red Hidrológica",
					client: "Aguas Andinas SpA",
					description: "Monitoreo de caudales con alertas tempranas.",
				}),
			}),
		)
		expect(metaRes.status).toBe(200)
		const metaJson = (await metaRes.json()) as {
			ok: boolean
			project: { pid: number; name: string }
		}
		expect(metaJson.ok).toBe(true)
		expect(metaJson.project.name).toBe("Cordillera — Red Hidrológica")

		// Upsert node #1 on project #5
		const nodeRes = await app.fetch(
			new Request("http://localhost:3001/api/projects/5/nodes/1", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					title: "Estaciones de Telemetría",
					description: "Instalación de 12 sensores ultrasónicos.",
					evidenceURIs: ["ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi"],
				}),
			}),
		)
		expect(nodeRes.status).toBe(200)

		// Upsert amendment #1 on project #5
		const amendRes = await app.fetch(
			new Request("http://localhost:3001/api/projects/5/amendments/1", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					title: "Adenda #1 · Panel Satelital",
					rationale: "Se incorpora respaldo satelital para zonas sin cobertura LTE.",
				}),
			}),
		)
		expect(amendRes.status).toBe(200)

		// Insert delivery & dispute logs
		const deliverRes = await app.fetch(
			new Request("http://localhost:3001/api/projects/5/nodes/1/disputes", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					actor: "GCONTRACTOR123",
					action: "deliver",
					note: "Entrega de acta de instalación firmada y telemetría inicial.",
					evidenceUri: "https://example.org/acta-estaciones.pdf",
				}),
			}),
		)
		expect(deliverRes.status).toBe(201)

		const disputeRes = await app.fetch(
			new Request("http://localhost:3001/api/projects/5/nodes/1/disputes", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					actor: "GCLIENT456",
					action: "dispute",
					note: "Falta calibración en estación #4; se solicita revisión técnica.",
				}),
			}),
		)
		expect(disputeRes.status).toBe(201)

		// Invalid action rejected
		const badDisputeRes = await app.fetch(
			new Request("http://localhost:3001/api/projects/5/nodes/1/disputes", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					actor: "GCLIENT456",
					action: "invalid",
					note: "should fail",
				}),
			}),
		)
		expect(badDisputeRes.status).toBe(400)

		// Fetch complete bundle
		const bundleRes = await app.fetch(
			new Request("http://localhost:3001/api/projects/5/bundle"),
		)
		expect(bundleRes.status).toBe(200)
		const bundle = (await bundleRes.json()) as {
			project: { name: string }
			nodes: Array<{ title: string; evidenceURIs: string[] }>
			amendments: Array<{ title: string }>
			disputes: Array<{ action: string; note: string }>
		}
		expect(bundle.project.name).toBe("Cordillera — Red Hidrológica")
		expect(bundle.nodes).toHaveLength(1)
		expect(bundle.nodes[0]?.evidenceURIs).toHaveLength(1)
		expect(bundle.amendments).toHaveLength(1)
		expect(bundle.disputes).toHaveLength(2)
		expect(bundle.disputes[0]?.action).toBe("deliver")
		expect(bundle.disputes[1]?.action).toBe("dispute")
	})

	test("handles CORS preflight for localhost:5173", async () => {
		const res = await app.fetch(
			new Request("http://localhost:3001/api/projects", {
				method: "OPTIONS",
				headers: { Origin: "http://localhost:5173" },
			}),
		)
		expect(res.status).toBe(204)
		expect(res.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:5173")
	})

	test("GET /api/projects/:pid/report.pdf generates a valid PDF 1.4 with Spanish chars and query params", async () => {
		// Add a dispute log with Spanish accents/ñ/¡¿ to project #1
		await app.fetch(
			new Request("http://localhost:3001/api/projects/1/nodes/2/disputes", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					actor: "GARBITER789",
					action: "resolve",
					note: "¿Cumple diseño? ¡Sí! Revisión de pantallas aprobada sin objeción.",
					evidenceUri: "https://example.org/resolucion-ui.pdf",
				}),
			}),
		)

		const res = await app.fetch(
			new Request(
				"http://localhost:3001/api/projects/1/report.pdf?version=2&budget=13500&funded=13500&coverage=100&contractId=CADENDA123456&muxedW=MBELL0001",
			),
		)
		expect(res.status).toBe(200)
		expect(res.headers.get("Content-Type")).toBe("application/pdf")
		expect(res.headers.get("Content-Disposition")).toBe(
			'attachment; filename="adenda-proyecto-1.pdf"',
		)

		const bytes = new Uint8Array(await res.arrayBuffer())
		const latin1 = Buffer.from(bytes).toString("latin1")

		expect(latin1.startsWith("%PDF-1.4\n")).toBe(true)
		expect(latin1.trimEnd().endsWith("%%EOF")).toBe(true)
		expect(latin1).toContain("/Encoding /WinAnsiEncoding")
		expect(latin1).toContain("Portal Minero")
		expect(latin1).toContain("Dise\u00f1o UI") // Diseño UI in WinAnsi (0xF1)
		expect(latin1).toContain("Auditor\u00eda") // Auditoría in WinAnsi (0xED)
		expect(latin1).toContain("$13,500.00 USDC")
		expect(latin1).toContain("100%")
		expect(latin1).toContain("MBELL0001")
		expect(latin1).toContain("stellar.expert/explorer/testnet/contract/CADENDA123456")
		expect(latin1).toContain("\u00bfCumple dise\u00f1o? \u00a1S\u00ed!")
	})

	test("POST /api/projects/:pid/report.pdf merges live on-chain snapshot with SQLite data", async () => {
		const res = await app.fetch(
			new Request("http://localhost:3001/api/projects/1/report.pdf", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					contractId: "CCONTRA99999",
					muxedW: "MBELLPROJECT1ADDR",
					project: { id: "1", version: "2" },
					dashboard: {
						project_id: "1",
						version: "2",
						budget: "135000000000", // 13,500 USDC in stroops
						funded: "100000000000", // 10,000 USDC in stroops
						coverage_bps: 7407,
						vault_balance: "35000000000",
						nodes: [
							{
								id: "1",
								amount: "50000000000",
								funded_amount: "50000000000",
								status: "Released",
							},
							{
								id: "2",
								amount: "36000000000",
								funded_amount: "36000000000",
								status: "Approved",
							},
						],
					},
				}),
			}),
		)
		expect(res.status).toBe(200)
		expect(res.headers.get("Content-Type")).toBe("application/pdf")

		const bytes = new Uint8Array(await res.arrayBuffer())
		const latin1 = Buffer.from(bytes).toString("latin1")

		expect(latin1.startsWith("%PDF-1.4\n")).toBe(true)
		expect(latin1.trimEnd().endsWith("%%EOF")).toBe(true)
		expect(latin1).toContain("$13,500.00 USDC")
		expect(latin1).toContain("$10,000.00 USDC")
		expect(latin1).toContain("$3,500.00 USDC")
		expect(latin1).toContain("74%")
		expect(latin1).toContain("Liberado")
		expect(latin1).toContain("Aprobado")
		expect(latin1).toContain("MBELLPROJECT1ADDR")
		expect(latin1).toContain("CCONTRA99999")

		// Verify exact PDF 1.4 xref table & startxref byte offsets
		const startXrefMatch = latin1.match(/startxref\n(\d+)\n%%EOF\n$/)
		expect(startXrefMatch).not.toBeNull()
		const xrefOffset = Number(startXrefMatch?.[1])
		expect(latin1.slice(xrefOffset, xrefOffset + 4)).toBe("xref")

		const xrefBlock = latin1.slice(xrefOffset, latin1.indexOf("trailer\n", xrefOffset))
		const entryLines = xrefBlock
			.split("\n")
			.filter((l) => /^\d{10} 00000 n $/.test(l))
		expect(entryLines.length).toBeGreaterThanOrEqual(6)
		entryLines.forEach((line, idx) => {
			const objOffset = Number(line.slice(0, 10))
			const expectedPrefix = `${idx + 1} 0 obj\n`
			expect(latin1.slice(objOffset, objOffset + expectedPrefix.length)).toBe(expectedPrefix)
		})
	})
})
