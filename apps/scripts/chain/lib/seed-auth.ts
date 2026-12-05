// Signed API writes for seed scripts.
// Mirrors the scheme verified by apps/api/src/auth/wallet.ts:
// ed25519 over canonicalJson({account, body, method, path, timestamp}).
// Uses relative imports only (scripts/ has no package of its own).

import { canonicalJson } from "../../../api/src/lib/hash.ts"
import { Keypair } from "../../../app-lib/sdk.ts"

export interface SeedSigner {
	account: string
	headers(
		method: string,
		path: string,
		bodyText: string,
	): Record<string, string>
}

export function createSeedSigner(secretSeed: string): SeedSigner | null {
	const secret = secretSeed.trim()
	if (!secret) return null
	let keypair: Keypair
	try {
		keypair = Keypair.fromSecret(secret)
	} catch {
		return null
	}
	const account = keypair.publicKey()
	return {
		account,
		headers(method, path, bodyText) {
			const timestamp = Math.floor(Date.now() / 1000)
			const payload = canonicalJson({
				account,
				body: bodyText,
				method: method.toUpperCase(),
				path,
				timestamp,
			})
			const sig = keypair.sign(new TextEncoder().encode(payload))
			return {
				"x-adenda-account": account,
				"x-adenda-timestamp": String(timestamp),
				"x-adenda-signature": Buffer.from(sig).toString("base64"),
			}
		},
	}
}

/** Seed identity from env. Null (with warning) when missing or invalid. */
export function loadSeedSignerFromEnv(): SeedSigner | null {
	const secret = (process.env.SEED_SECRET_KEY || "").trim()
	if (!secret) return null
	const signer = createSeedSigner(secret)
	if (!signer) {
		console.warn(
			"  ⚠ SEED_SECRET_KEY is not a valid Stellar secret seed — skipping API sync",
		)
	}
	return signer
}
