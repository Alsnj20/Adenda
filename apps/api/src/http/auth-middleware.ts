import type { SQL } from "bun"
import type { MiddlewareHandler } from "hono"
import type { auth as defaultAuth } from "../auth"
import { bellConfig, bellRead } from "../bell-indexer"
import type { AppEnv, Identity } from "./context"

export type AuthProvider = {
	handler: typeof defaultAuth.handler
	api: {
		getSession: (opts: { headers: Headers }) => Promise<{
			user: {
				id: string
				email: string
				name?: string | null
				emailVerified: boolean
			}
			session: { id: string }
		} | null>
	}
}

export function requireSession(
	sql: SQL,
	auth: AuthProvider,
): MiddlewareHandler<AppEnv> {
	return async (c, next) => {
		const session = await auth.api.getSession({ headers: c.req.raw.headers })
		if (!session?.user.emailVerified) {
			return c.json({ error: "Verified session required" }, 401)
		}
		const email = session.user.email.toLowerCase()
		const [account] = await sql<{ user_id: string }[]>`
			INSERT INTO app_users (auth_user_id, email, display_name)
			VALUES (${session.user.id}, ${email}, ${session.user.name || ""})
			ON CONFLICT (auth_user_id) DO UPDATE SET email = EXCLUDED.email
			RETURNING user_id`
		if (!account) {
			return c.json({ error: "Account provisioning failed" }, 500)
		}
		const userId = account.user_id
		const keys = await sql<{ public_key: string }[]>`
			SELECT public_key FROM wallet_links
			WHERE user_id = ${userId} AND network = 'testnet'
			ORDER BY public_key`
		c.set("user", {
			userId,
			email,
			sessionId: session.session.id,
			wallets: keys.map((key) => key.public_key),
		})
		await next()
	}
}

export async function isPlatformOperator(
	user: Identity,
	roomContract?: string | null,
): Promise<boolean> {
	const config = bellConfig()
	if (!config || (roomContract && roomContract !== config.contractId))
		return false
	try {
		const { platform_admin: admin } = (await bellRead(
			config,
			"get_config",
		)) as { platform_admin: string }
		return user.wallets.includes(admin)
	} catch {
		return false
	}
}
