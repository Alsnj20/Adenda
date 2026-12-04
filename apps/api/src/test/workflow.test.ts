import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { Keypair } from "@stellar/stellar-sdk"
import { appOrigin } from "../auth"
import { createApp } from "../bootstrap/app"
import { createPgPool, runMigrations } from "../db/index"
import type { ProjectBundle } from "../db/types"
import { canonicalJson, sha256Hex } from "../lib/hash"
import { generateProjectReportPdf } from "../services/pdf-report"
import { encodePdfText } from "../services/pdf-writer"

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
		expect(encoded).toContain(
			"Dise\u00f1o \\(UI\\) -> \u00bfS\u00ed? \u00a1Auditor\u00eda!",
		)
	})

	test("generateProjectReportPdf builds valid PDF 1.4 with verified xref, meta_hash, and RPC KPIs", () => {
		const metaHash = sha256Hex({
			pid: 1,
			name: "AndesTech — Portal Minero",
			client: "Minera del Sur S.A.",
			description: "Plataforma operativa.",
		})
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
				{
					pid: 1,
					nid: 1,
					title: "Diseño UI",
					description: "Pantallas del portal.",
					evidenceURIs: [],
					metaHash: sha256Hex({ nid: 1 }),
				},
				{
					pid: 1,
					nid: 2,
					title: "Auditoría",
					description: "Revisión integral.",
					evidenceURIs: [],
					metaHash: sha256Hex({ nid: 2 }),
				},
			],
			amendments: [
				{
					pid: 1,
					aid: 1,
					title: "Adenda #1 · Reportes PDF",
					rationale: "Exportación regulatoria.",
					metaHash: sha256Hex({ aid: 1 }),
					createdAt: "2026-12-01T00:00:00.000Z",
				},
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
		const xrefBlock = latin1.slice(
			xrefOff,
			latin1.indexOf("trailer\n", xrefOff),
		)
		const entries = xrefBlock
			.split("\n")
			.filter((l) => /^\d{10} 00000 n $/.test(l))
		expect(entries.length).toBeGreaterThanOrEqual(6)
		entries.forEach((line, idx) => {
			const off = Number(line.slice(0, 10))
			expect(latin1.slice(off, off + `${idx + 1} 0 obj\n`.length)).toBe(
				`${idx + 1} 0 obj\n`,
			)
		})
	})
})

const databaseUrl = process.env.ADENDA_TEST_DATABASE_URL
const mailpit = process.env.ADENDA_TEST_MAILPIT_URL

test.skipIf(!databaseUrl || !mailpit)(
	"email sign-in and invitations grant only the selected room",
	async () => {
		const sql = createPgPool(databaseUrl)
		await runMigrations(sql)
		const app = createApp(sql)
		const suffix = crypto.randomUUID()
		const business = `business-${suffix}@example.test`
		const client = `client-${suffix}@example.test`
		const outsider = `outsider-${suffix}@example.test`

		function request(path: string, body?: unknown, cookie?: string) {
			return app.fetch(
				new Request(new URL(path, appOrigin), {
					method: body === undefined ? "GET" : "POST",
					headers: {
						Origin: appOrigin,
						"Content-Type": "application/json",
						...(cookie ? { Cookie: cookie } : {}),
					},
					body: body === undefined ? undefined : JSON.stringify(body),
				}),
			)
		}

		async function emailText(email: string, subject: RegExp) {
			for (let attempt = 0; attempt < 30; attempt++) {
				const res = await fetch(`${mailpit}/api/v1/messages`)
				expect(res.ok).toBe(true)
				const { messages } = (await res.json()) as {
					messages: {
						ID: string
						To: { Address: string }[]
						Subject: string
					}[]
				}
				const message = messages.find(
					(entry) =>
						entry.To.some(({ Address }) => Address === email) &&
						subject.test(entry.Subject),
				)
				if (message) {
					const response = await fetch(
						`${mailpit}/api/v1/message/${message.ID}`,
					)
					const { Text } = (await response.json()) as { Text: string }
					return Text
				}
				await Bun.sleep(100)
			}
			throw new Error(`Email not captured for ${email}`)
		}

		async function signIn(email: string) {
			const sent = await request("/api/auth/email-otp/send-verification-otp", {
				email,
				type: "sign-in",
			})
			expect(sent.status).toBe(200)
			const code = (await emailText(email, /sign-in code/i)).match(
				/\b\d{6}\b/,
			)?.[0]
			expect(code).toBeDefined()
			const signIn = await request("/api/auth/sign-in/email-otp", {
				email,
				otp: code,
			})
			expect(signIn.status).toBe(200)
			const cookie = signIn.headers
				.getSetCookie()
				.map((entry) => entry.split(";")[0])
				.join("; ")
			expect(cookie).toBeTruthy()
			return cookie
		}

		try {
			expect((await request("/api/rooms")).status).toBe(401)
			const businessCookie = await signIn(business)
			expect(
				(await request("/api/rooms", { name: "Private room" }, businessCookie))
					.status,
			).toBe(403)
			expect(
				(await request("/api/business-applications", {}, businessCookie))
					.status,
			).toBe(202)
			await sql`UPDATE business_accounts SET status = 'approved'
			WHERE user_id = (SELECT user_id FROM app_users WHERE email = ${business})`
			const created = await request(
				"/api/rooms",
				{ name: "Private room" },
				businessCookie,
			)
			expect(created.status).toBe(201)
			const { projectId } = (await created.json()) as { projectId: string }
			const [namespace] = await sql<{ metadata_pid: string }[]>`
			SELECT metadata_pid::text FROM projects WHERE project_id = ${projectId}`
			expect(Number(namespace?.metadata_pid)).toBeLessThan(0)
			expect(
				await sql`SELECT pid FROM projects_meta WHERE pid = ${namespace?.metadata_pid}`,
			).toHaveLength(0)

			const invited = await request(
				`/api/rooms/${projectId}/invitations`,
				{ email: client, role: "client" },
				businessCookie,
			)
			expect(invited.status).toBe(201)
			const token = (await emailText(client, /invited|invitación/i)).match(
				/[?&]token=([a-zA-Z0-9_-]+)/,
			)?.[1]
			expect(token).toBeDefined()
			const outsiderCookie = await signIn(outsider)
			expect(
				(await request("/api/invitations/accept", { token }, outsiderCookie))
					.ok,
			).toBe(false)
			expect(
				(await request(`/api/rooms/${projectId}`, undefined, outsiderCookie))
					.ok,
			).toBe(false)

			const clientCookie = await signIn(client)
			expect(
				(await request("/api/invitations/accept", { token }, clientCookie)).ok,
			).toBe(true)
			expect(
				(await request(`/api/rooms/${projectId}`, undefined, clientCookie))
					.status,
			).toBe(200)
			expect(
				(
					await request(
						`/api/rooms/${projectId}/invitations`,
						{ email: outsider, role: "provider" },
						clientCookie,
					)
				).status,
			).toBe(403)
			const membership =
				await sql`SELECT role FROM project_memberships JOIN app_users USING (user_id)
			WHERE project_id = ${projectId} AND email = ${client}`
			expect(membership.map((row) => row.role)).toEqual(["client"])
			await sql`UPDATE projects SET status = 'active' WHERE project_id = ${projectId}`
			const [clientAccount] =
				await sql`SELECT user_id FROM app_users WHERE email = ${client}`
			const revoke = await app.fetch(
				new Request(
					new URL(
						`/api/rooms/${projectId}/members/${clientAccount?.user_id}`,
						appOrigin,
					),
					{
						method: "DELETE",
						headers: { Origin: appOrigin, Cookie: businessCookie },
					},
				),
			)
			expect(revoke.status).toBe(409)
			const keypair = Keypair.random()
			const address = keypair.publicKey()
			const challengeResponse = await request(
				"/api/wallets/challenge",
				{ address },
				clientCookie,
			)
			expect(challengeResponse.ok).toBe(true)
			const { challengeId, message } = (await challengeResponse.json()) as {
				challengeId: string
				message: string
			}
			const digest = createHash("sha256")
				.update("Stellar Signed Message:\n")
				.update(message)
				.digest()
			const proof = {
				challengeId,
				signature: Buffer.from(keypair.sign(digest)).toString("base64"),
			}
			expect(
				(await request("/api/wallets/verify", proof, outsiderCookie)).status,
			).toBe(403)
			expect(
				(await request("/api/wallets/verify", proof, clientCookie)).status,
			).toBe(200)
			expect(
				(await request("/api/wallets/verify", proof, clientCookie)).status,
			).toBe(403)
			expect(
				(await request("/api/projects/999901/deposits", { status: "claimed" }))
					.ok,
			).toBe(false)
		} finally {
			await sql.close()
		}
	},
	30_000,
)
