import { createMiddleware } from "hono/factory"
import { HTTPException } from "hono/http-exception"
import {
	WALLET_ERROR_MESSAGES,
	WALLET_HEADER_ACCOUNT,
	WALLET_HEADER_SIGNATURE,
	WALLET_HEADER_TIMESTAMP,
	verifyWalletSignature,
} from "./wallet"

export interface WalletActorVariables {
	actor: string
}

/**
 * Hono middleware: rejects requests without a valid wallet signature (401 ES JSON)
 * and sets `c.get("actor")` to the verified G… account.
 *
 * Mount in routes.ts (Hono app) ahead of every POST/PUT route:
 * `app.use("/api/*", requireWallet())`.
 */
export function requireWallet() {
	return createMiddleware<{ Variables: WalletActorVariables }>(
		async (c, next) => {
			if (
				c.req.method === "GET" ||
				c.req.method === "HEAD" ||
				c.req.method === "OPTIONS"
			) {
				return next()
			}
			const rawBody = await c.req.text().catch(() => "")
			const failure = verifyWalletSignature({
				account: c.req.header(WALLET_HEADER_ACCOUNT) ?? "",
				body: rawBody,
				method: c.req.method,
				path: new URL(c.req.url).pathname,
				signature: c.req.header(WALLET_HEADER_SIGNATURE) ?? "",
				timestamp: c.req.header(WALLET_HEADER_TIMESTAMP) ?? "",
			})
			if (failure) {
				throw new HTTPException(401, {
					message: WALLET_ERROR_MESSAGES[failure],
				})
			}
			c.set("actor", (c.req.header(WALLET_HEADER_ACCOUNT) ?? "").trim())
			await next()
		},
	)
}

/**
 * Plain-fetch equivalent for the current hand-rolled `createApp` router:
 * verifies the wallet headers of a raw Request and returns the actor.
 * Returns `{ ok: false, status: 401, message }` instead of throwing so the
 * caller can reuse `jsonResponse(req, { error: message }, 401)`.
 */
export async function verifyWalletRequest(
	req: Request,
	nowSecs?: number,
): Promise<
	{ ok: true; actor: string } | { ok: false; status: 401; message: string }
> {
	if (
		req.method === "GET" ||
		req.method === "HEAD" ||
		req.method === "OPTIONS"
	) {
		return {
			ok: false,
			status: 401,
			message: "Autenticación de wallet requerida",
		}
	}
	const body = await req
		.clone()
		.text()
		.catch(() => "")
	const failure = verifyWalletSignature({
		account: req.headers.get(WALLET_HEADER_ACCOUNT) ?? "",
		body,
		method: req.method,
		path: new URL(req.url).pathname,
		signature: req.headers.get(WALLET_HEADER_SIGNATURE) ?? "",
		timestamp: req.headers.get(WALLET_HEADER_TIMESTAMP) ?? "",
		nowSecs,
	})
	if (failure)
		return { ok: false, status: 401, message: WALLET_ERROR_MESSAGES[failure] }
	const actor = (req.headers.get(WALLET_HEADER_ACCOUNT) ?? "").trim()
	return { ok: true, actor }
}
