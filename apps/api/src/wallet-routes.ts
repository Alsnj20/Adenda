import type { SQL } from "bun"
import { createHash, randomUUID } from "node:crypto"
import { Keypair, StrKey } from "@stellar/stellar-sdk"
import { appOrigin } from "./auth"
import { jsonResponse, readJsonBody } from "./legacy-http"

export const uuidPattern = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
export const isUuid = (value: unknown): value is string =>
	typeof value === "string" && new RegExp(`^${uuidPattern}$`, "i").test(value)

export type Identity = { userId: string; email: string; wallets: string[]; sessionId: string }

export function verifyWalletMessage(address: string, message: string, signature: string) {
	if (!StrKey.isValidEd25519PublicKey(address) || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return false
	const digest = createHash("sha256").update("Stellar Signed Message:\n").update(message).digest()
	return Keypair.fromPublicKey(address).verify(digest, Buffer.from(signature, "base64"))
}

export async function handleWallet(sql: SQL, req: Request, path: string, user: Identity) {
	if (req.method !== "POST") return
	const parsed = await readJsonBody(req)
	if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)
	if (path === "/api/wallets/challenge") {
		const { address } = parsed.data
		if (typeof address !== "string" || !StrKey.isValidEd25519PublicKey(address)) {
			return jsonResponse(req, { error: "A Stellar account address is required" }, 400)
		}
		const challengeId = randomUUID()
		const message = `Adenda wallet verification\n${appOrigin}\nStellar Testnet\nAddress: ${address}\nChallenge: ${challengeId}`
		await sql`
			INSERT INTO wallet_challenges (challenge_id, user_id, session_id, public_key, message, expires_at)
			VALUES (${challengeId}, ${user.userId}, ${user.sessionId}, ${address}, ${message}, now() + interval '5 minutes')
			ON CONFLICT (session_id, public_key) DO UPDATE SET
				challenge_id = EXCLUDED.challenge_id, message = EXCLUDED.message, expires_at = EXCLUDED.expires_at`
		return jsonResponse(req, { challengeId, message })
	}
	if (path !== "/api/wallets/verify") return
	const { challengeId, signature } = parsed.data
	if (!isUuid(challengeId) || typeof signature !== "string") {
		return jsonResponse(req, { error: "A challenge ID and signature are required" }, 400)
	}
	const result = await sql.begin(async (tx) => {
		const [challenge] = await tx`
			SELECT public_key, message FROM wallet_challenges
			WHERE challenge_id = ${challengeId} AND user_id = ${user.userId}
			AND session_id = ${user.sessionId} AND expires_at > now() FOR UPDATE`
		if (!challenge || !verifyWalletMessage(challenge.public_key, challenge.message, signature)) return null
		await tx`DELETE FROM wallet_challenges WHERE challenge_id = ${challengeId}`
		const [link] = await tx`
			INSERT INTO wallet_links (user_id, network, public_key, verified_at)
			VALUES (${user.userId}, 'testnet', ${challenge.public_key}, now())
			ON CONFLICT (network, public_key) DO UPDATE SET verified_at = EXCLUDED.verified_at
			WHERE wallet_links.user_id = EXCLUDED.user_id RETURNING public_key`
		return link?.public_key ?? false
	})
	if (result === false) return jsonResponse(req, { error: "Wallet belongs to another account" }, 409)
	if (!result) return jsonResponse(req, { error: "Invalid or expired wallet challenge" }, 403)
	return jsonResponse(req, { publicKey: result })
}
