import type { SQL } from "bun"
import { Hono } from "hono"
import { type AppEnv, isUuid, readJsonBody, str } from "../http/context"
import { AdendaApiError } from "../http/errors"
import type { ApiEnv } from "../lib/env"
import {
	AnchorAuthError,
	type AnchorFetch,
	type AnchorWithdrawalStatus,
	assertAnchorDomainAllowed,
	assertAnchorTestnet,
	assertWithdrawRange,
	discoverSep24Server,
	fetchAnchorInfo,
	fetchAnchorTransaction,
	fetchSep10Token,
	mapSep24Status,
	parseAmountToStroops,
	postInteractiveWithdraw,
	stroopsToAmount,
	TEST_ANCHOR_DOMAIN,
} from "../services/anchor"

export interface WithdrawalRouteDeps {
	networkPassphrase?: string
	anchorDomain?: string
	anchorFetch?: AnchorFetch
}

interface WithdrawalRow {
	withdrawal_id: string
	user_id: string
	network: string
	asset_code: string
	amount_stroops: string
	anchor_domain: string
	anchor_transaction_id: string
	status: string
	interactive_url: string
	more_info_url: string
	details: unknown
	created_at: string | Date
	updated_at: string | Date
}

function toJson(row: WithdrawalRow, mappedStatus?: AnchorWithdrawalStatus) {
	return {
		id: row.withdrawal_id,
		assetCode: row.asset_code,
		amount: stroopsToAmount(BigInt(row.amount_stroops)),
		anchorDomain: row.anchor_domain,
		anchorTransactionId: row.anchor_transaction_id || null,
		status: mappedStatus ?? row.status,
		interactiveUrl: row.interactive_url || null,
		moreInfoUrl: row.more_info_url || null,
		createdAt:
			row.created_at instanceof Date
				? row.created_at.toISOString()
				: row.created_at,
		updatedAt:
			row.updated_at instanceof Date
				? row.updated_at.toISOString()
				: row.updated_at,
	}
}

export function createWithdrawalRoutes(
	sql: SQL,
	deps?: WithdrawalRouteDeps,
): Hono<AppEnv> {
	const app = new Hono<AppEnv>()
	const domain = deps?.anchorDomain ?? TEST_ANCHOR_DOMAIN
	const guardEnv: Pick<ApiEnv, "NETWORK_PASSPHRASE"> = deps?.networkPassphrase
		? { NETWORK_PASSPHRASE: deps.networkPassphrase }
		: // NOTE: routes resolve the passphrase lazily so tests can override
			// `process.env` before the first request hits the handler.
			{
				get NETWORK_PASSPHRASE(): string {
					return (
						process.env.NETWORK_PASSPHRASE ??
						"Test SDF Network ; September 2015"
					)
				},
			}

	/**
	 * Inicia un retiro fiat demo (SEP-24) contra el anchor de pruebas.
	 * Descubre el transfer server vía stellar.toml, valida el activo en
	 * /info, abre la transacción interactiva y devuelve la popup URL.
	 * Los fondos se mueven wallet-usuario <-> anchor; la plataforma solo
	 * registra referencias (ids + urls), nunca datos bancarios.
	 */
	app.post("/api/withdrawals", async (c) => {
		assertAnchorTestnet(guardEnv)
		assertAnchorDomainAllowed(domain)
		const user = c.get("user")
		const body = await readJsonBody(c)
		const amountRaw = str(body.amount)
		const assetCode = str(body.asset_code || "USDC").toUpperCase() || "USDC"
		const account = str(body.account || "")
		if (!/^[A-Z0-9]{1,12}$/.test(assetCode)) {
			throw new AdendaApiError(400, "Código de activo inválido.")
		}
		const stroops = parseAmountToStroops(amountRaw)
		if (stroops === null) {
			throw new AdendaApiError(
				400,
				"El monto debe ser un decimal positivo con hasta 7 decimales.",
			)
		}

		const [inserted] = await sql<WithdrawalRow[]>`
			INSERT INTO anchor_withdrawals (user_id, network, asset_code, amount_stroops, anchor_domain)
			VALUES (${user.userId}, 'testnet', ${assetCode}, ${stroops.toString()}, ${domain})
			RETURNING *`
		if (!inserted)
			throw new AdendaApiError(500, "No se pudo registrar el retiro.")
		const created: WithdrawalRow = inserted

		try {
			const server = await discoverSep24Server(domain, deps?.anchorFetch)
			const info = await fetchAnchorInfo(server, deps?.anchorFetch)
			const amountDecimal = Number(stroops) / 10_000_000
			assertWithdrawRange(info, assetCode, amountDecimal)
			const { token } = await fetchSep10Token(
				domain,
				guardEnv.NETWORK_PASSPHRASE,
				deps?.anchorFetch,
			)
			// NOTE: no se reenvía `account` al anchor: el JWT SEP-10 demo está
			// ligado a una llave efímera y el anchor rechaza cuentas distintas
			// ("account does not match the one in the token"). El popup
			// interactivo recoge la cuenta del usuario. Producción: SEP-10 con
			// la wallet del usuario y reenvío de su cuenta.
			const interactive = await postInteractiveWithdraw(
				server,
				{ assetCode, amount: stroopsToAmount(stroops) },
				{ fetchFn: deps?.anchorFetch, authToken: token },
			)
			const [updated] = await sql<WithdrawalRow[]>`
				UPDATE anchor_withdrawals
				SET anchor_transaction_id = ${interactive.id},
					interactive_url = ${interactive.url},
					status = 'incomplete',
					details = ${JSON.stringify({ server, sep10Token: token, ...(account ? { account } : {}) })}::text::jsonb,
					updated_at = now()
				WHERE withdrawal_id = ${created.withdrawal_id} AND user_id = ${user.userId}
				RETURNING *`
			return c.json(
				{ withdrawal: toJson(updated ?? created, "incomplete") },
				201,
			)
		} catch (err) {
			await sql`
				UPDATE anchor_withdrawals SET status = 'failed', updated_at = now()
				WHERE withdrawal_id = ${created.withdrawal_id} AND user_id = ${user.userId}`
			if (err instanceof AnchorAuthError) {
				throw new AdendaApiError(502, err.message)
			}
			throw err
		}
	})

	/** Lista los retiros demo del usuario autenticado (más recientes primero). */
	app.get("/api/withdrawals", async (c) => {
		assertAnchorTestnet(guardEnv)
		const user = c.get("user")
		const rows = await sql<WithdrawalRow[]>`
			SELECT * FROM anchor_withdrawals
			WHERE user_id = ${user.userId}
			ORDER BY created_at DESC LIMIT 50`
		return c.json({ withdrawals: rows.map((row) => toJson(row)) })
	})

	/**
	 * Consulta el estado SEP-24 en el anchor (`GET /transaction`), lo mapea
	 * a la máquina de estados interna y lo persiste. Testnet-only.
	 */
	app.get("/api/withdrawals/:id", async (c) => {
		assertAnchorTestnet(guardEnv)
		const user = c.get("user")
		const id = c.req.param("id")
		if (!isUuid(id)) {
			throw new AdendaApiError(400, "Withdrawal ID is required")
		}
		const [row] = await sql<WithdrawalRow[]>`
			SELECT * FROM anchor_withdrawals
			WHERE withdrawal_id = ${id} AND user_id = ${user.userId}`
		if (!row) return c.json({ error: "Withdrawal not found" }, 404)
		if (!row.anchor_transaction_id || row.status === "failed") {
			return c.json({ withdrawal: toJson(row) })
		}
		const details = (row.details ?? {}) as {
			server?: string
			sep10Token?: string
		}
		const server =
			details.server ??
			(await discoverSep24Server(row.anchor_domain, deps?.anchorFetch))
		const authToken =
			details.sep10Token ||
			(
				await fetchSep10Token(
					row.anchor_domain,
					guardEnv.NETWORK_PASSPHRASE,
					deps?.anchorFetch,
				)
			).token
		const tx = await fetchAnchorTransaction(server, row.anchor_transaction_id, {
			fetchFn: deps?.anchorFetch,
			authToken,
		}).catch((err: unknown) => {
			if (err instanceof AnchorAuthError) {
				throw new AdendaApiError(502, err.message)
			}
			throw err
		})
		const mapped = mapSep24Status(tx.status)
		const [updated] = await sql<WithdrawalRow[]>`
			UPDATE anchor_withdrawals
			SET status = ${mapped},
				more_info_url = ${tx.moreInfoUrl},
				details = details || ${JSON.stringify({
					anchorStatus: tx.status,
					withdrawAnchorAccount: tx.withdrawAnchorAccount,
					amountIn: tx.amountIn,
				})}::text::jsonb,
				updated_at = now()
			WHERE withdrawal_id = ${row.withdrawal_id} AND user_id = ${user.userId}
			RETURNING *`
		return c.json({ withdrawal: toJson(updated ?? row, mapped) })
	})

	return app
}
