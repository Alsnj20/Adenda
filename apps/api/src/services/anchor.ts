import {
	Keypair,
	StrKey,
	type Transaction,
	TransactionBuilder,
} from "@stellar/stellar-sdk"
import { AdendaApiError } from "../http/errors"
import type { ApiEnv } from "../lib/env"

export const TEST_ANCHOR_DOMAIN = "testanchor.stellar.org"
export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015"

/** Internal withdrawal state machine recorded by Adenda. */
export type AnchorWithdrawalStatus =
	| "started"
	| "pending_user"
	| "incomplete"
	| "complete"
	| "failed"

export const ANCHOR_WITHDRAWAL_STATUSES: readonly AnchorWithdrawalStatus[] = [
	"started",
	"pending_user",
	"incomplete",
	"complete",
	"failed",
]

export function isAnchorWithdrawalStatus(
	value: unknown,
): value is AnchorWithdrawalStatus {
	return (
		typeof value === "string" &&
		(ANCHOR_WITHDRAWAL_STATUSES as readonly string[]).includes(value)
	)
}

/**
 * HARD testnet guard. Throws unless the API is configured for the Stellar
 * testnet. Both the withdrawal entry route and the status polling route call
 * this before touching the anchor, so a mainnet-configured deploy can never
 * start or follow a fiat off-ramp round-trip.
 */
export function assertAnchorTestnet(
	env: Pick<ApiEnv, "NETWORK_PASSPHRASE">,
): void {
	if (env.NETWORK_PASSPHRASE === TESTNET_PASSPHRASE) return
	throw new AdendaApiError(
		403,
		"Retiros fiat deshabilitados: la red configurada no es testnet. " +
			"El off-ramp demo solo opera en Stellar testnet.",
	)
}

export function assertAnchorDomainAllowed(domain: string): void {
	if (domain === TEST_ANCHOR_DOMAIN) return
	throw new AdendaApiError(
		403,
		`Anchor no permitido en demo: ${domain}. Solo ${TEST_ANCHOR_DOMAIN}.`,
	)
}

export type AnchorFetch = (
	input: string,
	init?: RequestInit,
) => Promise<Response>

const defaultFetch: AnchorFetch = (input, init) => fetch(input, init)

export interface AnchorAssetRule {
	enabled: boolean
	minAmount?: number
	maxAmount?: number
}

export interface AnchorInfo {
	server: string
	withdraw: Record<string, AnchorAssetRule>
	deposit: Record<string, AnchorAssetRule>
}

export interface InteractiveWithdraw {
	id: string
	url: string
}

export interface InteractiveDeposit {
	id: string
	url: string
}

export class AnchorAuthError extends Error {
	constructor(message = "El anchor requiere autenticación SEP-10.") {
		super(message)
		this.name = "AnchorAuthError"
	}
}

function asRecord(value: unknown): Record<string, unknown> | null {
	return typeof value === "object" && value !== null
		? (value as Record<string, unknown>)
		: null
}

/** Extracts TRANSFER_SERVER_SEP0024 from a stellar.toml document. */
export function parseTransferServerSep24(toml: string): string | null {
	const match = toml.match(/^\s*TRANSFER_SERVER_SEP0024\s*=\s*"([^"]+)"/m)
	const server = match?.[1]?.trim()?.replace(/\/+$/, "")
	return server?.startsWith("https://") ? server : null
}

/** Fetches the raw stellar.toml for an allowlisted anchor domain. */
export async function fetchAnchorToml(
	domain: string,
	fetchFn: AnchorFetch = defaultFetch,
): Promise<string> {
	assertAnchorDomainAllowed(domain)
	let res: Response
	try {
		res = await fetchFn(`https://${domain}/.well-known/stellar.toml`, {
			headers: { Accept: "application/toml, text/plain" },
		})
	} catch {
		throw new AdendaApiError(502, `No se pudo contactar al anchor ${domain}.`)
	}
	if (!res.ok) {
		throw new AdendaApiError(
			502,
			`El anchor ${domain} no publicó stellar.toml (${res.status}).`,
		)
	}
	return res.text()
}

/** SEP-1 discovery: resolves the SEP-24 transfer server for an anchor domain. */
export async function discoverSep24Server(
	domain: string,
	fetchFn: AnchorFetch = defaultFetch,
): Promise<string> {
	const server = parseTransferServerSep24(
		await fetchAnchorToml(domain, fetchFn),
	)
	if (!server) {
		throw new AdendaApiError(
			502,
			`El anchor ${domain} no anuncia TRANSFER_SERVER_SEP0024.`,
		)
	}
	return server
}

/** Extracts WEB_AUTH_ENDPOINT from a stellar.toml document. */
export function parseWebAuthEndpoint(toml: string): string | null {
	const match = toml.match(/^\s*WEB_AUTH_ENDPOINT\s*=\s*"([^"]+)"/m)
	const endpoint = match?.[1]?.trim()?.replace(/\/+$/, "")
	return endpoint?.startsWith("https://") ? endpoint : null
}

/** Extracts the first SIGNING_KEY from a stellar.toml document. */
export function parseAnchorSigningKey(toml: string): string | null {
	const match = toml.match(/^\s*SIGNING_KEY\s*=\s*"([^"]+)"/m)
	const key = match?.[1]?.trim() ?? ""
	return /^G[A-Z2-7]{55}$/.test(key) ? key : null
}

export interface Sep10Token {
	token: string
	clientAccount: string
}

/**
 * SEP-10 Web Authentication against the anchor.
 * Demo-grade: the challenge is signed with an ephemeral keypair (the anchor
 * binds the interactive session to it; the user's real wallet pays inside the
 * popup). Production must SEP-10 with the user's own wallet instead.
 */
export async function fetchSep10Token(
	domain: string,
	networkPassphrase: string,
	fetchFn: AnchorFetch = defaultFetch,
): Promise<Sep10Token> {
	const toml = await fetchAnchorToml(domain, fetchFn)
	const endpoint = parseWebAuthEndpoint(toml)
	const serverKey = parseAnchorSigningKey(toml)
	if (!endpoint || !serverKey) {
		throw new AdendaApiError(
			502,
			`El anchor ${domain} no anuncia SEP-10 (WEB_AUTH_ENDPOINT/SIGNING_KEY).`,
		)
	}
	if (new URL(endpoint).hostname !== domain) {
		throw new AdendaApiError(
			502,
			`WEB_AUTH_ENDPOINT fuera del dominio ${domain}.`,
		)
	}
	const client = Keypair.random()
	const clientAccount = client.publicKey()
	let res: Response
	try {
		res = await fetchFn(
			`${endpoint}?account=${encodeURIComponent(clientAccount)}`,
			{ headers: { Accept: "application/json" } },
		)
	} catch {
		throw new AdendaApiError(502, `SEP-10 sin respuesta de ${domain}.`)
	}
	if (!res.ok) {
		throw new AdendaApiError(502, `SEP-10 challenge rechazado (${res.status}).`)
	}
	const challenge = asRecord(await res.json().catch(() => null))
	const challengeXdr =
		typeof challenge?.transaction === "string" ? challenge.transaction : ""
	const tx = readChallengeTx(challengeXdr, networkPassphrase, serverKey)
	tx.sign(client)
	const envelope = String(tx.toEnvelope().toXDR("base64"))
	let tokenRes: Response
	try {
		tokenRes = await fetchFn(endpoint, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json",
			},
			body: JSON.stringify({ transaction: envelope }),
		})
	} catch {
		throw new AdendaApiError(502, `SEP-10 sin respuesta de ${domain}.`)
	}
	if (!tokenRes.ok) {
		throw new AdendaApiError(
			502,
			`SEP-10 token rechazado (${tokenRes.status}).`,
		)
	}
	const payload = asRecord(await tokenRes.json().catch(() => null))
	const token = typeof payload?.token === "string" ? payload.token : ""
	if (!token) {
		throw new AdendaApiError(502, "SEP-10: el anchor no devolvió token.")
	}
	return { token, clientAccount }
}

/** Parses and validates a SEP-10 challenge transaction (demo scope). */
function readChallengeTx(
	challengeXdr: string,
	networkPassphrase: string,
	serverKey: string,
): Transaction {
	if (!challengeXdr) {
		throw new AdendaApiError(502, "SEP-10: challenge vacío.")
	}
	let tx: Transaction
	try {
		tx = TransactionBuilder.fromXDR(
			challengeXdr,
			networkPassphrase,
		) as Transaction
	} catch {
		throw new AdendaApiError(502, "SEP-10: challenge inválido.")
	}
	if (tx.source !== serverKey) {
		throw new AdendaApiError(502, "SEP-10: challenge no emitido por el anchor.")
	}
	if (tx.sequence !== "0") {
		throw new AdendaApiError(502, "SEP-10: secuencia de challenge inválida.")
	}
	const now = Math.floor(Date.now() / 1000)
	const minTime = Number(tx.timeBounds?.minTime ?? 0)
	const maxTime = Number(tx.timeBounds?.maxTime ?? 0)
	if (!(minTime <= now && now <= maxTime)) {
		throw new AdendaApiError(502, "SEP-10: challenge expirado.")
	}
	const ops = tx.operations as unknown as {
		type?: unknown
		name?: unknown
		source?: unknown
	}[]
	const [firstOp, secondOp] = ops
	if (
		!firstOp ||
		firstOp.type !== "manageData" ||
		typeof firstOp.name !== "string" ||
		!firstOp.name.endsWith(" auth")
	) {
		throw new AdendaApiError(502, "SEP-10: challenge con formato inesperado.")
	}
	if (
		!secondOp ||
		secondOp.type !== "manageData" ||
		secondOp.name !== "web_auth_domain" ||
		secondOp.source !== serverKey
	) {
		throw new AdendaApiError(
			502,
			"SEP-10: challenge sin web_auth_domain del anchor.",
		)
	}
	const signature = tx.signatures[0]?.signature
	if (
		!signature ||
		!Keypair.fromPublicKey(serverKey).verify(tx.hash(), signature)
	) {
		throw new AdendaApiError(502, "SEP-10: firma del anchor inválida.")
	}
	return tx
}

/** GET {server}/info — validates the asset is enabled for SEP-24 withdrawal. */
export async function fetchAnchorInfo(
	server: string,
	fetchFn: AnchorFetch = defaultFetch,
): Promise<AnchorInfo> {
	let res: Response
	try {
		res = await fetchFn(`${server}/info`)
	} catch {
		throw new AdendaApiError(502, "No se pudo leer /info del anchor.")
	}
	if (!res.ok) {
		throw new AdendaApiError(502, `El anchor respondió ${res.status} en /info.`)
	}
	const body = asRecord(await res.json())
	const withdrawRaw = asRecord(body?.withdraw) ?? {}
	const withdraw: Record<string, AnchorAssetRule> = {}
	for (const [code, ruleRaw] of Object.entries(withdrawRaw)) {
		const rule = asRecord(ruleRaw)
		if (!rule) continue
		const entry: AnchorAssetRule = { enabled: rule.enabled === true }
		if (typeof rule.min_amount === "number") entry.minAmount = rule.min_amount
		if (typeof rule.max_amount === "number") entry.maxAmount = rule.max_amount
		withdraw[code] = entry
	}
	const depositRaw = asRecord(body?.deposit) ?? {}
	const deposit: Record<string, AnchorAssetRule> = {}
	for (const [code, ruleRaw] of Object.entries(depositRaw)) {
		const rule = asRecord(ruleRaw)
		if (!rule) continue
		const entry: AnchorAssetRule = { enabled: rule.enabled === true }
		if (typeof rule.min_amount === "number") entry.minAmount = rule.min_amount
		if (typeof rule.max_amount === "number") entry.maxAmount = rule.max_amount
		deposit[code] = entry
	}
	return { server, withdraw, deposit }
}

export function assertWithdrawRange(
	info: AnchorInfo,
	assetCode: string,
	amount: number,
): void {
	const rule = info.withdraw[assetCode]
	if (!rule?.enabled) {
		throw new AdendaApiError(
			409,
			`El anchor no ofrece retiro demo de ${assetCode}.`,
		)
	}
	if (
		(rule.minAmount !== undefined && amount < rule.minAmount) ||
		(rule.maxAmount !== undefined && amount > rule.maxAmount)
	) {
		const min = rule.minAmount ?? 0
		const max = rule.maxAmount ?? Number.POSITIVE_INFINITY
		throw new AdendaApiError(
			409,
			`Monto fuera del rango demo del anchor (${min}–${max} ${assetCode}).`,
		)
	}
}
export function assertDepositRange(
	info: AnchorInfo,
	assetCode: string,
	amount: number,
): void {
	const rule = info.deposit[assetCode]
	if (!rule?.enabled) {
		throw new AdendaApiError(
			409,
			`El anchor no ofrece depósito demo de ${assetCode}.`,
		)
	}
	if (
		(rule.minAmount !== undefined && amount < rule.minAmount) ||
		(rule.maxAmount !== undefined && amount > rule.maxAmount)
	) {
		const min = rule.minAmount ?? 0
		const max = rule.maxAmount ?? Number.POSITIVE_INFINITY
		throw new AdendaApiError(
			409,
			`Monto fuera del rango demo del anchor (${min}–${max} ${assetCode}).`,
		)
	}
}

function encodeForm(params: Record<string, string>): FormData {
	const form = new FormData()
	for (const [k, v] of Object.entries(params)) form.append(k, v)
	return form
}

/**
 * POST {server}/transactions/withdraw/interactive.
 * Returns the popup URL the wallet must open for the anchor KYC flow.
 * Throws AnchorAuthError when the anchor demands SEP-10 auth first.
 */
export async function postInteractiveWithdraw(
	server: string,
	params: { assetCode: string; amount: string; account?: string },
	options?: { fetchFn?: AnchorFetch; authToken?: string },
): Promise<InteractiveWithdraw> {
	const fetchFn = options?.fetchFn ?? defaultFetch
	const body: Record<string, string> = {
		asset_code: params.assetCode,
		amount: params.amount,
	}
	const account = params.account?.trim()
	if (account) {
		if (!StrKey.isValidEd25519PublicKey(account)) {
			throw new AdendaApiError(400, "La cuenta Stellar de origen no es válida.")
		}
		body.account = account
	}
	const headers: Record<string, string> = {}
	if (options?.authToken) headers.Authorization = `Bearer ${options.authToken}`
	let res: Response
	try {
		res = await fetchFn(`${server}/transactions/withdraw/interactive`, {
			method: "POST",
			headers,
			body: encodeForm(body),
		})
	} catch {
		throw new AdendaApiError(502, "No se pudo iniciar el retiro en el anchor.")
	}
	const payload = asRecord(await res.json().catch(() => null))
	if (res.status === 401 || res.status === 403) {
		if (
			payload?.type === "authentication_required" ||
			typeof payload?.error === "string"
		) {
			throw new AnchorAuthError(
				"El anchor exige autenticación SEP-10: completa el flujo en la ventana del anchor.",
			)
		}
	}
	if (!res.ok || !payload) {
		const detail =
			typeof payload?.error === "string" ? payload.error : `HTTP ${res.status}`
		throw new AdendaApiError(502, `El anchor rechazó el retiro: ${detail}`)
	}
	if (
		payload.type === "interactive_customer_info_needed" &&
		typeof payload.id === "string" &&
		typeof payload.url === "string"
	) {
		return { id: payload.id, url: payload.url }
	}
	throw new AdendaApiError(
		502,
		"Respuesta inesperada del anchor al iniciar el retiro.",
	)
}
/**
 * POST {server}/transactions/deposit/interactive.
 * Returns the popup URL the wallet must open for the anchor KYC flow.
 * Throws AnchorAuthError when the anchor demands SEP-10 auth first.
 * NOTE: never forwards `account` — the demo SEP-10 JWT is bound to an
 * ephemeral key and the anchor 400s mismatches; the interactive popup
 * collects the user account. See withdrawals.ts NOTE.
 */
export async function postInteractiveDeposit(
	server: string,
	params: { assetCode: string; amount: string },
	options?: { fetchFn?: AnchorFetch; authToken?: string },
): Promise<InteractiveDeposit> {
	const fetchFn = options?.fetchFn ?? defaultFetch
	const body: Record<string, string> = {
		asset_code: params.assetCode,
		amount: params.amount,
	}
	const headers: Record<string, string> = {}
	if (options?.authToken) headers.Authorization = `Bearer ${options.authToken}`
	let res: Response
	try {
		res = await fetchFn(`${server}/transactions/deposit/interactive`, {
			method: "POST",
			headers,
			body: encodeForm(body),
		})
	} catch {
		throw new AdendaApiError(
			502,
			"No se pudo iniciar el depósito en el anchor.",
		)
	}
	const payload = asRecord(await res.json().catch(() => null))
	if (res.status === 401 || res.status === 403) {
		if (
			payload?.type === "authentication_required" ||
			typeof payload?.error === "string"
		) {
			throw new AnchorAuthError(
				"El anchor exige autenticación SEP-10: completa el flujo en la ventana del anchor.",
			)
		}
	}
	if (!res.ok || !payload) {
		const detail =
			typeof payload?.error === "string" ? payload.error : `HTTP ${res.status}`
		throw new AdendaApiError(502, `El anchor rechazó el depósito: ${detail}`)
	}
	if (
		payload.type === "interactive_customer_info_needed" &&
		typeof payload.id === "string" &&
		typeof payload.url === "string"
	) {
		return { id: payload.id, url: payload.url }
	}
	throw new AdendaApiError(
		502,
		"Respuesta inesperada del anchor al iniciar el depósito.",
	)
}

export interface AnchorTransaction {
	id: string
	status: string
	moreInfoUrl: string
	withdrawAnchorAccount: string | null
	amountIn: string | null
}

/** GET {server}/transaction?id=… — raw SEP-24 transaction record. */
export async function fetchAnchorTransaction(
	server: string,
	anchorTransactionId: string,
	options?: { fetchFn?: AnchorFetch; authToken?: string },
): Promise<AnchorTransaction> {
	const fetchFn = options?.fetchFn ?? defaultFetch
	const headers: Record<string, string> = { Accept: "application/json" }
	if (options?.authToken) headers.Authorization = `Bearer ${options.authToken}`
	let res: Response
	try {
		res = await fetchFn(
			`${server}/transaction?id=${encodeURIComponent(anchorTransactionId)}`,
			{ headers },
		)
	} catch {
		throw new AdendaApiError(
			502,
			"No se pudo consultar el estado en el anchor.",
		)
	}
	if (res.status === 401 || res.status === 403) {
		throw new AnchorAuthError(
			"El anchor exige autenticación SEP-10 para consultar el estado.",
		)
	}
	if (!res.ok) {
		throw new AdendaApiError(
			502,
			`El anchor respondió ${res.status} al consultar el estado.`,
		)
	}
	const tx = asRecord(asRecord(await res.json().catch(() => null))?.transaction)
	if (!tx || typeof tx.id !== "string" || typeof tx.status !== "string") {
		throw new AdendaApiError(502, "Estado de retiro ilegible en el anchor.")
	}
	return {
		id: tx.id,
		status: tx.status,
		moreInfoUrl: typeof tx.more_info_url === "string" ? tx.more_info_url : "",
		withdrawAnchorAccount:
			typeof tx.withdraw_anchor_account === "string"
				? tx.withdraw_anchor_account
				: null,
		amountIn: typeof tx.amount_in === "string" ? tx.amount_in : null,
	}
}

/**
 * Maps the SEP-24 transaction status vocabulary onto Adenda's recorded
 * state machine (started/pending_user/incomplete/complete/failed):
 * - `incomplete` → incomplete (anchor espera datos/KYC en su webapp)
 * - completed → complete
 * - error/expired/refunded/too_small/too_large/no_market → failed
 * - any other interim status (pending_*, on_hold) → pending_user
 */
export function mapSep24Status(status: string): AnchorWithdrawalStatus {
	switch (status) {
		case "incomplete":
			return "incomplete"
		case "completed":
			return "complete"
		case "error":
		case "expired":
		case "refunded":
		case "too_small":
		case "too_large":
		case "no_market":
			return "failed"
		default:
			return "pending_user"
	}
}

/**
 * Parses a decimal USDC amount string into stroops (7 decimals).
 * Returns null when the format is invalid.
 */
export function parseAmountToStroops(input: string): bigint | null {
	if (!/^\d+(\.\d{1,7})?$/.test(input.trim())) return null
	const [whole, frac = ""] = input.trim().split(".")
	if (whole === undefined) return null
	const stroops =
		BigInt(whole) * 10_000_000n + BigInt(frac.padEnd(7, "0") || "0")
	return stroops > 0n ? stroops : null
}

/** Formats stroops back to a display amount string. */
export function stroopsToAmount(stroops: bigint): string {
	const whole = stroops / 10_000_000n
	const frac = (stroops % 10_000_000n).toString().padStart(7, "0")
	return `${whole}.${frac}`.replace(/\.?0+$/, "") || "0"
}
