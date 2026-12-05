import type { SQL } from "bun"
import { createHash, randomUUID } from "node:crypto"
import { Keypair, StrKey } from "@stellar/stellar-sdk"
import { Hono } from "hono"
import { appOrigin } from "../auth"
import { isUuid, readJsonBody, type AppEnv } from "../http/context"

export function verifyWalletMessage(address: string, message: string, signature: string): boolean {
	if (!StrKey.isValidEd25519PublicKey(address) || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return false
	const digest = createHash("sha256").update("Stellar Signed Message:\n").update(message).digest()
	return Keypair.fromPublicKey(address).verify(digest, Buffer.from(signature, "base64"))
}

export function createWalletRoutes(sql: SQL): Hono<AppEnv> {
	const app = new Hono<AppEnv>()

	app.post("/api/wallets/challenge", async (c) => {
		const user = c.get("user")
		const { address } = await readJsonBody(c)
		if (typeof address !== "string" || !StrKey.isValidEd25519PublicKey(address)) {
			return c.json({ error: "A Stellar account address is required" }, 400)
		}
		const challengeId = randomUUID()
		const message = `Adenda wallet verification\n${appOrigin}\nStellar Testnet\nAddress: ${address}\nChallenge: ${challengeId}`
		await sql`
			INSERT INTO wallet_challenges (challenge_id, user_id, session_id, public_key, message, expires_at)
			VALUES (${challengeId}, ${user.userId}, ${user.sessionId}, ${address}, ${message}, now() + interval '5 minutes')
			ON CONFLICT (session_id, public_key) DO UPDATE SET
				challenge_id = EXCLUDED.challenge_id, message = EXCLUDED.message, expires_at = EXCLUDED.expires_at`
		return c.json({ challengeId, message })
	})

	app.post("/api/wallets/verify", async (c) => {
		const user = c.get("user")
		const { challengeId, signature } = await readJsonBody(c)
		if (!isUuid(challengeId) || typeof signature !== "string") {
			return c.json({ error: "A challenge ID and signature are required" }, 400)
		}
		const result = await sql.begin(async (tx) => {
			const [challenge] = await tx<{ public_key: string; message: string }[]>`
				SELECT public_key, message FROM wallet_challenges
				WHERE challenge_id = ${challengeId} AND user_id = ${user.userId}
					AND session_id = ${user.sessionId} AND expires_at > now() FOR UPDATE`
			if (!challenge || !verifyWalletMessage(challenge.public_key, challenge.message, signature)) return null
			await tx`DELETE FROM wallet_challenges WHERE challenge_id = ${challengeId}`
			const allowReassign =
				process.env.NODE_ENV !== "production" &&
				process.env.ALLOW_DEMO_WALLET_REASSIGN === "true"
			const [link] = allowReassign
				? await tx<{ public_key: string }[]>`
					INSERT INTO wallet_links (user_id, network, public_key, verified_at)
					VALUES (${user.userId}, 'testnet', ${challenge.public_key}, now())
					ON CONFLICT (network, public_key) DO UPDATE SET
						user_id = EXCLUDED.user_id, verified_at = EXCLUDED.verified_at
					RETURNING public_key`
				: await tx<{ public_key: string }[]>`
					INSERT INTO wallet_links (user_id, network, public_key, verified_at)
					VALUES (${user.userId}, 'testnet', ${challenge.public_key}, now())
					ON CONFLICT (network, public_key) DO UPDATE SET verified_at = EXCLUDED.verified_at
					WHERE wallet_links.user_id = EXCLUDED.user_id RETURNING public_key`
			return link?.public_key ?? false
		})
		if (result === false) return c.json({ error: "Wallet belongs to another account" }, 409)
		if (!result) return c.json({ error: "Invalid or expired wallet challenge" }, 403)
		return c.json({ publicKey: result })
	})

	return app
}
