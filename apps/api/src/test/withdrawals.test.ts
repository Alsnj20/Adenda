import { describe, expect, test } from "bun:test"
import { Hono } from "hono"
import { appOrigin } from "../auth"
import { requireSession } from "../http/auth-middleware"
import { corsAndOriginGuard } from "../http/context"
import { notFound, onError } from "../http/errors"
import { createWithdrawalRoutes } from "../routes/withdrawals"
import {
	type AnchorWithdrawalStatus,
	assertAnchorDomainAllowed,
	assertAnchorTestnet,
	mapSep24Status,
	parseAmountToStroops,
	parseTransferServerSep24,
	stroopsToAmount,
	TEST_ANCHOR_DOMAIN,
} from "../services/anchor"
import { type FakeSession, makeFakeAuth, withTestDb } from "./harness"

const TESTNET = "Test SDF Network ; September 2015"
const MAINNET = "Public Global Stellar Network ; September 2015"

function sessions(): Map<string, FakeSession> {
	return new Map([
		[
			"user",
			{
				id: "u-wd",
				email: "retiros@adenda.test",
				name: "Retiros",
				emailVerified: true,
				sessionId: "s-wd",
			},
		],
	])
}

/** Mutable Polaris-like stub: status advances as the test drives it. */
function makeAnchorStub(initial: { status?: string } = {}) {
	const state = {
		status: initial.status ?? "incomplete",
		interactiveCalls: 0,
	}
	const stub = async (input: string, init?: RequestInit): Promise<Response> => {
		const url = String(input)
		const json = (body: unknown, status = 200) =>
			new Response(JSON.stringify(body), {
				status,
				headers: { "Content-Type": "application/json" },
			})
		if (url.endsWith("/.well-known/stellar.toml")) {
			return new Response(
				`TRANSFER_SERVER_SEP0024 = "https://anchor.demo/sep24"\n` +
					`NETWORK_PASSPHRASE = "${TESTNET}"\n`,
				{ status: 200 },
			)
		}
		if (url.endsWith("/sep24/info")) {
			return json({
				withdraw: { USDC: { enabled: true, min_amount: 1, max_amount: 10 } },
				fee: { enabled: false },
			})
		}
		if (url.endsWith("/sep24/transactions/withdraw/interactive")) {
			state.interactiveCalls += 1
			const assetCode =
				init?.body instanceof FormData
					? init.body.get("asset_code")
					: new URLSearchParams(
							typeof init?.body === "string" ? init.body : "",
						).get("asset_code")
			if (assetCode !== "USDC") {
				return json({ error: "unsupported asset" }, 400)
			}
			return json({
				type: "interactive_customer_info_needed",
				url: "https://anchor.demo/sep24/transactions/withdraw/webapp?id=tx-demo-1",
				id: "tx-demo-1",
			})
		}
		if (url.includes("/sep24/transaction")) {
			return json({
				transaction: {
					id: "tx-demo-1",
					kind: "withdrawal",
					status: state.status,
					more_info_url: "https://anchor.demo/sep24/tx/tx-demo-1",
					amount_in: "5.0000000",
					withdraw_anchor_account: "GDEMOANCHORACCOUNT",
				},
			})
		}
		return json({ error: "not found" }, 404)
	}
	return { stub, state }
}

function mount(
	sql: Parameters<typeof createWithdrawalRoutes>[0],
	deps?: {
		networkPassphrase?: string
		anchorDomain?: string
		anchorFetch?: (input: string, init?: RequestInit) => Promise<Response>
	},
) {
	const auth = makeFakeAuth(sessions(), sql)
	const app = new Hono()
	app.onError(onError)
	app.notFound(notFound)
	app.use("*", corsAndOriginGuard)
	app.use("/api/*", requireSession(sql, auth))
	app.route("/", createWithdrawalRoutes(sql, deps))
	return app
}

function req(
	path: string,
	opts: { method?: string; session?: string; body?: unknown } = {},
): Request {
	const headers: Record<string, string> = { Origin: appOrigin }
	if (opts.session) headers["x-test-session"] = opts.session
	if (opts.body !== undefined) headers["Content-Type"] = "application/json"
	return new Request(new URL(path, appOrigin), {
		method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
		headers,
		body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
	})
}

describe("anchor service (pure)", () => {
	test("mapSep24Status cubre el vocabulario SEP-24", () => {
		const cases: Array<[string, AnchorWithdrawalStatus]> = [
			["incomplete", "incomplete"],
			["pending_user_transfer_start", "pending_user"],
			["pending_user_transfer_complete", "pending_user"],
			["pending_user", "pending_user"],
			["pending_anchor", "pending_user"],
			["pending_external", "pending_user"],
			["pending_stellar", "pending_user"],
			["pending_trust", "pending_user"],
			["on_hold", "pending_user"],
			["completed", "complete"],
			["error", "failed"],
			["expired", "failed"],
			["refunded", "failed"],
			["too_small", "failed"],
			["too_large", "failed"],
			["no_market", "failed"],
			["whatever_future", "pending_user"],
		]
		for (const [sep24, expected] of cases) {
			expect(mapSep24Status(sep24)).toBe(expected)
		}
	})

	test("parseAmountToStroops valida decimales USDC (7)", () => {
		expect(parseAmountToStroops("5")).toBe(50_000_000n)
		expect(parseAmountToStroops("5.25")).toBe(52_500_000n)
		expect(parseAmountToStroops("0.0000001")).toBe(1n)
		expect(parseAmountToStroops("0")).toBeNull()
		expect(parseAmountToStroops("-3")).toBeNull()
		expect(parseAmountToStroops("1.12345678")).toBeNull()
		expect(parseAmountToStroops("abc")).toBeNull()
		expect(parseAmountToStroops("")).toBeNull()
	})

	test("stroopsToAmount redondea la ida y vuelta", () => {
		expect(stroopsToAmount(52_500_000n)).toBe("5.25")
		expect(stroopsToAmount(50_000_000n)).toBe("5")
	})

	test("parseTransferServerSep24 solo acepta https", () => {
		expect(
			parseTransferServerSep24(
				'TRANSFER_SERVER_SEP0024 = "https://anchor.demo/sep24"\n',
			),
		).toBe("https://anchor.demo/sep24")
		expect(
			parseTransferServerSep24(
				'TRANSFER_SERVER_SEP0024 = "http://anchor.demo/sep24"\n',
			),
		).toBeNull()
		expect(parseTransferServerSep24('VERSION = "1"\n')).toBeNull()
	})

	test("guard testnet rechaza mainnet y dominios ajenos", () => {
		function messageOf(fn: () => void): string {
			try {
				fn()
			} catch (err) {
				return err instanceof Error ? err.message : String(err)
			}
			return "<no-throw>"
		}
		expect(
			messageOf(() => assertAnchorTestnet({ NETWORK_PASSPHRASE: TESTNET })),
		).toBe("<no-throw>")
		expect(
			messageOf(() => assertAnchorTestnet({ NETWORK_PASSPHRASE: MAINNET })),
		).toMatch(/testnet/i)
		expect(messageOf(() => assertAnchorDomainAllowed(TEST_ANCHOR_DOMAIN))).toBe(
			"<no-throw>",
		)
		expect(
			messageOf(() => assertAnchorDomainAllowed("anchor.evil.example")),
		).toMatch(/testanchor/i)
	})
})

describe("withdrawals routes (stub anchor hermético)", () => {
	test("401 sin sesión; 400 con monto inválido", async () => {
		await withTestDb(async ({ sql }) => {
			const { stub } = makeAnchorStub()
			const app = mount(sql, { anchorFetch: stub })
			expect(
				(await app.request(req("/api/withdrawals", { body: { amount: "5" } })))
					.status,
			).toBe(401)
			const bad = await app.request(
				req("/api/withdrawals", {
					session: "user",
					body: { amount: "no-num" },
				}),
			)
			expect(bad.status).toBe(400)
		})
	})

	test("403 cuando la red no es testnet (guardia de entrada y de consulta)", async () => {
		await withTestDb(async ({ sql }) => {
			const { stub } = makeAnchorStub()
			const app = mount(sql, {
				networkPassphrase: MAINNET,
				anchorFetch: stub,
			})
			const denied = await app.request(
				req("/api/withdrawals", { session: "user", body: { amount: "5" } }),
			)
			expect(denied.status).toBe(403)
			const deniedBody = (await denied.json()) as { error: string }
			expect(deniedBody.error).toMatch(/testnet/)
			const listed = await app.request(
				req("/api/withdrawals", { session: "user" }),
			)
			expect(listed.status).toBe(403)
		})
	})

	test("initiate devuelve popup URL y registra started→incomplete", async () => {
		await withTestDb(async ({ sql }) => {
			const { stub, state } = makeAnchorStub()
			const app = mount(sql, { anchorFetch: stub })
			const res = await app.request(
				req("/api/withdrawals", {
					session: "user",
					body: { amount: "5", asset_code: "USDC" },
				}),
			)
			expect(res.status).toBe(201)
			const payload = (await res.json()) as {
				withdrawal: Record<string, unknown>
			}
			expect(payload.withdrawal.status).toBe("incomplete")
			expect(payload.withdrawal.interactiveUrl).toBe(
				"https://anchor.demo/sep24/transactions/withdraw/webapp?id=tx-demo-1",
			)
			expect(payload.withdrawal.anchorTransactionId).toBe("tx-demo-1")
			expect(state.interactiveCalls).toBe(1)

			const rows = await sql<
				{ status: string; anchor_transaction_id: string }[]
			>`
				SELECT status, anchor_transaction_id FROM anchor_withdrawals`
			expect(rows).toHaveLength(1)
			expect(rows[0]?.status).toBe("incomplete")
			expect(rows[0]?.anchor_transaction_id).toBe("tx-demo-1")
		})
	})

	test("monto fuera de rango del anchor marca failed y responde 409", async () => {
		await withTestDb(async ({ sql }) => {
			const { stub } = makeAnchorStub()
			const app = mount(sql, { anchorFetch: stub })
			const res = await app.request(
				req("/api/withdrawals", {
					session: "user",
					body: { amount: "999" },
				}),
			)
			expect(res.status).toBe(409)
			const rows = await sql<{ status: string }[]>`
				SELECT status FROM anchor_withdrawals`
			expect(rows[0]?.status).toBe("failed")
		})
	})

	test("polling avanza incomplete→pending_user→complete y persiste", async () => {
		await withTestDb(async ({ sql }) => {
			const { stub, state } = makeAnchorStub()
			const app = mount(sql, { anchorFetch: stub })
			const created = (await (
				await app.request(
					req("/api/withdrawals", {
						session: "user",
						body: { amount: "5" },
					}),
				)
			).json()) as { withdrawal: { id: string } }
			const id = created.withdrawal.id

			state.status = "pending_user_transfer_start"
			const pending = (await (
				await app.request(req(`/api/withdrawals/${id}`, { session: "user" }))
			).json()) as { withdrawal: { status: string } }
			expect(pending.withdrawal.status).toBe("pending_user")

			state.status = "completed"
			const done = (await (
				await app.request(req(`/api/withdrawals/${id}`, { session: "user" }))
			).json()) as {
				withdrawal: { status: string; moreInfoUrl: string }
			}
			expect(done.withdrawal.status).toBe("complete")
			expect(done.withdrawal.moreInfoUrl).toContain("anchor.demo")

			const rows = await sql<{ status: string }[]>`
				SELECT status FROM anchor_withdrawals WHERE withdrawal_id = ${id}`
			expect(rows[0]?.status).toBe("complete")

			const listed = (await (
				await app.request(req("/api/withdrawals", { session: "user" }))
			).json()) as { withdrawals: unknown[] }
			expect(listed.withdrawals).toHaveLength(1)
		})
	})

	test("estado error del anchor se registra como failed", async () => {
		await withTestDb(async ({ sql }) => {
			const { stub, state } = makeAnchorStub()
			const app = mount(sql, { anchorFetch: stub })
			const created = (await (
				await app.request(
					req("/api/withdrawals", {
						session: "user",
						body: { amount: "2" },
					}),
				)
			).json()) as { withdrawal: { id: string } }
			state.status = "error"
			const res = (await (
				await app.request(
					req(`/api/withdrawals/${created.withdrawal.id}`, { session: "user" }),
				)
			).json()) as { withdrawal: { status: string } }
			expect(res.withdrawal.status).toBe("failed")
		})
	})

	test("retiro ajeno no es visible (404)", async () => {
		await withTestDb(async ({ sql }) => {
			const { stub } = makeAnchorStub()
			const app = mount(sql, { anchorFetch: stub })
			const res = await app.request(
				req("/api/withdrawals/00000000-0000-4000-8000-000000000000", {
					session: "user",
				}),
			)
			expect(res.status).toBe(404)
		})
	})
})
