import { describe, expect, test } from "bun:test"
import { createPgPool, runMigrations } from "../db"
import { canonicalJson, sha256Hex } from "../lib/hash"
import { generateProjectReportPdf } from "../services/pdf-report"
import { encodePdfText } from "../services/pdf-writer"
import { createApp } from "../http/routes"
import type { ProjectBundle } from "../db/types"

describe("hash utilities", () => {
	test("canonicalJson produces deterministic sorted keys", () => {
		const a = canonicalJson({ b: 2, a: 1, nested: { z: true, y: [3, 1] } })
		const b = canonicalJson({ nested: { y: [3, 1], z: true }, a: 1, b: 2 })
		expect(a).toBe(b)
		expect(a).toBe('{"a":1,"b":2,"nested":{"y":[3,1],"z":true}}')
	})

	test("sha256Hex returns 64-char lowercase hex matching BytesN<32>", () => {
		const h1 = sha256Hex({ pid: 1, name: "AndesTech", client: "Minera" })
		const h2 = sha256Hex({ client: "Minera", name: "AndesTech", pid: 1 })
		expect(h1).toBe(h2)
		expect(h1).toMatch(/^[0-9a-f]{64}$/)
	})
})

describe("modular PDF 1.4 generator", () => {
	test("encodePdfText encodes WinAnsi Spanish characters and escapes delimiters", () => {
		const encoded = encodePdfText("Diseño (UI) → ¿Sí? ¡Auditoría!")
		expect(encoded).toContain("Dise\u00f1o \\(UI\\) -> \u00bfS\u00ed? \u00a1Auditor\u00eda!")
	})

	test("generateProjectReportPdf builds valid PDF 1.4 with verified xref, meta_hash, and RPC KPIs", () => {
		const metaHash = sha256Hex({ pid: 1, name: "AndesTech — Portal Minero", client: "Minera del Sur S.A.", description: "Plataforma operativa." })
		const bundle: ProjectBundle = {
			version: 1,
			project: {
				pid: 1,
				name: "AndesTech — Portal Minero",
				client: "Minera del Sur S.A.",
				description: "Plataforma operativa.",
				metaHash,
				createdAt: "2026-12-01T00:00:00.000Z",
				updatedAt: "2026-12-01T00:00:00.000Z",
			},
			nodes: [
				{ pid: 1, nid: 1, title: "Diseño UI", description: "Pantallas del portal.", evidenceURIs: [], metaHash: sha256Hex({ nid: 1 }) },
				{ pid: 1, nid: 2, title: "Auditoría", description: "Revisión integral.", evidenceURIs: [], metaHash: sha256Hex({ nid: 2 }) },
			],
			amendments: [
				{ pid: 1, aid: 1, title: "Adenda #1 · Reportes PDF", rationale: "Exportación regulatoria.", metaHash: sha256Hex({ aid: 1 }), createdAt: "2026-12-01T00:00:00.000Z" },
			],
			disputes: [
				{
					id: 1,
					pid: 1,
					nid: 1,
					actor: "GARBITER789",
					action: "resolve",
					note: "¿Cumple diseño? ¡Sí! Aprobado.",
					evidenceUri: "https://example.org/resolucion.pdf",
					evidenceHash: sha256Hex({ id: 1 }),
					createdAt: "2026-12-01T01:00:00.000Z",
				},
			],
		}

		const bytes = generateProjectReportPdf({
			pid: 1,
			bundle,
			muxedW: "MBELLPROJECT1ADDR",
			contractId: "CCONTRA99999",
			financial: { budgetUsdc: 999, fundedUsdc: 111 },
			onChain: {
				verified: true,
				contractId: "CCONTRA99999",
				rpcUrl: "https://soroban-testnet.stellar.org",
				project: { id: "1", version: "2", meta_hash: metaHash },
				dashboard: {
					project_id: "1",
					version: "2",
					budget: "135000000000",
					funded: "100000000000",
					coverage_bps: 7407,
					vault_balance: "35000000000",
					nodes: [
						{ id: "1", amount: "50000000000", funded_amount: "50000000000", status: "Released" },
						{ id: "2", amount: "36000000000", funded_amount: "36000000000", status: "Approved" },
					],
				},
			},
		})

		const latin1 = Buffer.from(bytes).toString("latin1")
		expect(latin1.startsWith("%PDF-1.4\n")).toBe(true)
		expect(latin1.trimEnd().endsWith("%%EOF")).toBe(true)
		expect(latin1).toContain("/Encoding /WinAnsiEncoding")
		expect(latin1).toContain("VERIFICADO ON-CHAIN")
		expect(latin1).toContain(metaHash)
		expect(latin1).toContain("$13,500.00 USDC")
		expect(latin1).toContain("$10,000.00 USDC")
		expect(latin1).toContain("$3,500.00 USDC")
		expect(latin1).toContain("74%")
		expect(latin1).toContain("Liberado")
		expect(latin1).toContain("Aprobado")
		expect(latin1).toContain("Dise\u00f1o UI")
		expect(latin1).toContain("Auditor\u00eda")
		expect(latin1).toContain("\u00bfCumple dise\u00f1o? \u00a1S\u00ed!")
		expect(latin1).toContain("MBELLPROJECT1ADDR")

		const startXref = latin1.match(/startxref\n(\d+)\n%%EOF\n$/)
		expect(startXref).not.toBeNull()
		const xrefOff = Number(startXref?.[1])
		expect(latin1.slice(xrefOff, xrefOff + 4)).toBe("xref")
		const xrefBlock = latin1.slice(xrefOff, latin1.indexOf("trailer\n", xrefOff))
		const entries = xrefBlock.split("\n").filter((l) => /^\d{10} 00000 n $/.test(l))
		expect(entries.length).toBeGreaterThanOrEqual(6)
		entries.forEach((line, idx) => {
			const off = Number(line.slice(0, 10))
			expect(latin1.slice(off, off + `${idx + 1} 0 obj\n`.length)).toBe(`${idx + 1} 0 obj\n`)
		})
	})
})

describe("PostgreSQL API integration", () => {
	test("CRUD, Bell deposits, and PDF endpoint work when Postgres is reachable", async () => {
		const sql = createPgPool()
		let reachable = false
		try {
			await sql`SELECT 1`
			reachable = true
		} catch {
			reachable = false
		}
		if (!reachable) {
			await sql.close()
			return
		}

		const testPid = 999901
		try {
			await runMigrations(sql)
			const app = createApp(sql)

			const health = (await (await app.fetch(new Request("http://localhost:3001/api/health"))).json()) as { ok: boolean; db: string }
			expect(health.ok).toBe(true)
			expect(health.db).toBe("postgres")

			const metaRes = await app.fetch(new Request(`http://localhost:3001/api/projects/${testPid}/meta`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ name: "Cordillera", client: "Aguas Andinas", description: "Red hidrológica." }),
			}))
			expect(metaRes.status).toBe(200)

			const nodeRes = await app.fetch(new Request(`http://localhost:3001/api/projects/${testPid}/nodes/1`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ title: "Sensores", description: "12 nodos.", evidenceURIs: ["ipfs://cid1"] }),
			}))
			expect(nodeRes.status).toBe(200)

			const amendRes = await app.fetch(new Request(`http://localhost:3001/api/projects/${testPid}/amendments/1`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ title: "Adenda #1", rationale: "Respaldo satelital." }),
			}))
			expect(amendRes.status).toBe(200)

			const dispRes = await app.fetch(new Request(`http://localhost:3001/api/projects/${testPid}/nodes/1/disputes`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ actor: "GCONTRACTOR", action: "deliver", note: "Acta firmada." }),
			}))
			expect(dispRes.status).toBe(201)

			const depRes = await app.fetch(new Request(`http://localhost:3001/api/projects/${testPid}/deposits`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ txHash: "tx_test_999901", ledger: 1000, aid: 0, muxId: "1", sender: "GFUNDER", amountStroops: "5000000000" }),
			}))
			expect(depRes.status).toBe(201)

			const bundle = (await (await app.fetch(new Request(`http://localhost:3001/api/projects/${testPid}/bundle`))).json()) as ProjectBundle
			expect(bundle.project?.name).toBe("Cordillera")
			expect(bundle.project?.metaHash).toMatch(/^[0-9a-f]{64}$/)
			expect(bundle.nodes).toHaveLength(1)
			expect(bundle.amendments).toHaveLength(1)
			expect(bundle.disputes).toHaveLength(1)

			const pdfRes = await app.fetch(new Request(`http://localhost:3001/api/projects/${testPid}/report.pdf`))
			expect(pdfRes.status).toBe(200)
			expect(pdfRes.headers.get("Content-Type")).toBe("application/pdf")
		} finally {
			await sql`DELETE FROM projects_meta WHERE pid = ${testPid}`
			await sql`DELETE FROM bell_deposits WHERE pid = ${testPid}`
			await sql.close()
		}
	})
})
