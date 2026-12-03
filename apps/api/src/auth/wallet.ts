import { Keypair, StrKey } from "@stellar/stellar-sdk"
import { canonicalJson } from "../lib/hash"

export const WALLET_HEADER_ACCOUNT = "x-adenda-account"
export const WALLET_HEADER_TIMESTAMP = "x-adenda-timestamp"
export const WALLET_HEADER_SIGNATURE = "x-adenda-signature"

/** Max clock skew in seconds accepted between signer and server. */
export const WALLET_MAX_SKEW_SECS = 300

export interface WalletSignPayload {
	account: string
	method: string
	path: string
	body: string
	timestamp: number
}

/**
 * Canonical payload the client signs (ed25519, base64 signature).
 * TODO(unify): move canonicalJson to @adenda/contracts and reuse it here.
 */
export function buildSignPayload(input: WalletSignPayload): string {
	return canonicalJson({
		account: input.account,
		body: input.body,
		method: input.method.toUpperCase(),
		path: input.path,
		timestamp: input.timestamp,
	})
}

// Base64 decoding with strict 64-byte ed25519 length check; null when malformed.
function decodeSignature(raw: string): Uint8Array | null {
	const trimmed = raw.trim()
	if (!trimmed) return null
	try {
		const bytes = Buffer.from(trimmed, "base64")
		if (bytes.length !== 64) return null
		return new Uint8Array(bytes)
	} catch {
		return null
	}
}

export type WalletVerifyError =
	| "missing_headers"
	| "invalid_account"
	| "invalid_timestamp"
	| "stale_timestamp"
	| "invalid_signature"

export const WALLET_ERROR_MESSAGES: Record<WalletVerifyError, string> = {
	missing_headers: "Faltan las cabeceras de autenticación de wallet",
	invalid_account: "Cuenta Stellar inválida (se espera G…)",
	invalid_timestamp: "Timestamp inválido (se esperan segundos unix)",
	stale_timestamp: "Firma expirada: el timestamp supera los 300s permitidos",
	invalid_signature: "Firma de wallet inválida",
}

export interface WalletVerifyInput {
	account: string
	method: string
	path: string
	body: string
	timestamp: string
	signature: string
	nowSecs?: number
}

export function verifyWalletSignature(input: WalletVerifyInput): WalletVerifyError | null {
	const account = input.account.trim()
	const signature = input.signature.trim()
	const timestampRaw = input.timestamp.trim()
	if (!account || !signature || !timestampRaw) return "missing_headers"
	if (!StrKey.isValidEd25519PublicKey(account)) return "invalid_account"
	if (!/^\d+$/.test(timestampRaw)) return "invalid_timestamp"
	const timestamp = Number(timestampRaw)
	if (!Number.isSafeInteger(timestamp)) return "invalid_timestamp"
	const nowSecs = input.nowSecs ?? Math.floor(Date.now() / 1000)
	if (Math.abs(nowSecs - timestamp) > WALLET_MAX_SKEW_SECS) return "stale_timestamp"
	const sigBytes = decodeSignature(signature)
	if (!sigBytes) return "invalid_signature"
	const payload = buildSignPayload({
		account,
		body: input.body,
		method: input.method,
		path: input.path,
		timestamp,
	})
	let valid = false
	try {
		valid = Keypair.fromPublicKey(account).verify(new TextEncoder().encode(payload), sigBytes)
	} catch {
		return "invalid_signature"
	}
	return valid ? null : "invalid_signature"
}
