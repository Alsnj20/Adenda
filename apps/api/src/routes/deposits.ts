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
	assertDepositRange,
	discoverSep24Server,
	fetchAnchorInfo,
	fetchAnchorTransaction,
	fetchSep10Token,
	mapSep24Status,
	parseAmountToStroops,
	postInteractiveDeposit,
	stroopsToAmount,
	TEST_ANCHOR_DOMAIN,
} from "../services/anchor"

export interface DepositRouteDeps {
	networkPassphrase?: string
	anchorDomain?: string
	anchorFetch?: AnchorFetch
}

interface DepositRow {
	deposit_id: string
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

function toJson(row: DepositRow, mappedStatus?: AnchorWithdrawalStatus) {
	return {
		id: row.deposit_id,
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

export function createDepositRoutes(
	sql: SQL,
	deps?: DepositRouteDeps,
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
	 * Inicia un depósito fiat demo (SEP-24) contra el anchor de pruebas.
	 * Descubre el transfer server vía stellar.toml, valida el activo en
	 * /info, abre la transacción interactiva y devuelve la popup URL.
	 * Los fondos se mueven wallet-usuario <-> anchor; la plataforma solo
	 * registra referencias (ids + urls), nunca datos bancarios.
	 */
	app.post("/api/deposits", async (c) => {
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

		const [inserted] = await sql<DepositRow[]>`
			INSERT INTO anchor_deposits (user_id, network, asset_code, amount_stroops, anchor_domain)
			VALUES (${user.userId}, 'testnet', ${assetCode}, ${stroops.toString()}, ${domain})
			RETURNING *`
		if (!inserted)
			throw new AdendaApiError(500, "No se pudo registrar el depósito.")
		const created: DepositRow = inserted

		try {
			const server = await discoverSep24Server(domain, deps?.anchorFetch)
			const info = await fetchAnchorInfo(server, deps?.anchorFetch)
			const amountDecimal = Number(stroops) / 10_000_000
			assertDepositRange(info, assetCode, amountDecimal)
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
			const interactive = await postInteractiveDeposit(
				server,
				{ assetCode, amount: stroopsToAmount(stroops) },
				{ fetchFn: deps?.anchorFetch, authToken: token },
			)
			const [updated] = await sql<DepositRow[]>`
				UPDATE anchor_deposits
				SET anchor_transaction_id = ${interactive.id},
					interactive_url = ${interactive.url},
					status = 'incomplete',
					details = ${JSON.stringify({ server, sep10Token: token, ...(account ? { account } : {}) })}::text::jsonb,
					updated_at = now()
				WHERE deposit_id = ${created.deposit_id} AND user_id = ${user.userId}
				RETURNING *`
			return c.json({ deposit: toJson(updated ?? created, "incomplete") }, 201)
		} catch (err) {
			await sql`
				UPDATE anchor_deposits SET status = 'failed', updated_at = now()
				WHERE deposit_id = ${created.deposit_id} AND user_id = ${user.userId}`
			if (err instanceof AnchorAuthError) {
				throw new AdendaApiError(502, err.message)
			}
			throw err
		}
	})

	/** Lista los depósitos demo del usuario autenticado (más recientes primero). */
	app.get("/api/deposits", async (c) => {
		assertAnchorTestnet(guardEnv)
		const user = c.get("user")
		const rows = await sql<DepositRow[]>`
			SELECT * FROM anchor_deposits
			WHERE user_id = ${user.userId}
			ORDER BY created_at DESC LIMIT 50`
		return c.json({ deposits: rows.map((row) => toJson(row)) })
	})

	/**
	 * Consulta el estado SEP-24 en el anchor (`GET /transaction`), lo mapea
	 * a la máquina de estados interna y lo persiste. Testnet-only.
	 */
	app.get("/api/deposits/:id", async (c) => {
		assertAnchorTestnet(guardEnv)
		const user = c.get("user")
		const id = c.req.param("id")
		if (!isUuid(id)) {
			throw new AdendaApiError(400, "Deposit ID is required")
		}
		const [row] = await sql<DepositRow[]>`
			SELECT * FROM anchor_deposits
			WHERE deposit_id = ${id} AND user_id = ${user.userId}`
		if (!row) return c.json({ error: "Deposit not found" }, 404)
		if (!row.anchor_transaction_id || row.status === "failed") {
			return c.json({ deposit: toJson(row) })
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
		const [updated] = await sql<DepositRow[]>`
			UPDATE anchor_deposits
			SET status = ${mapped},
				more_info_url = ${tx.moreInfoUrl},
				details = details || ${JSON.stringify({
					anchorStatus: tx.status,
					amountIn: tx.amountIn,
				})}::text::jsonb,
				updated_at = now()
			WHERE deposit_id = ${row.deposit_id} AND user_id = ${user.userId}
			RETURNING *`
		return c.json({ deposit: toJson(updated ?? row, mapped) })
	})

	return app
}
