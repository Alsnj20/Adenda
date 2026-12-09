import type { SQL } from "bun"
import { Hono } from "hono"
import { auth as defaultAuth } from "../auth"
import { type AuthProvider, requireSession } from "../http/auth-middleware"
import { corsAndOriginGuard } from "../http/context"
import { notFound, onError } from "../http/errors"
import { createAccountRoutes } from "../routes/accounts"
import { createAgreementRoutes } from "../routes/agreement"
import { createDepositRoutes } from "../routes/deposits"
import { createEventRoutes } from "../routes/events"
import { createJoinAcceptRoutes, createJoinPreviewRoutes } from "../routes/join"
import { createPublicRoutes } from "../routes/public"
import { createRoomRoutes } from "../routes/rooms"
import {
	createRoomStatusRoutes,
	type StatusRouteDeps,
} from "../routes/rooms-status"
import { createWalletRoutes } from "../routes/wallets"
import { createWithdrawalRoutes } from "../routes/withdrawals"
import type { Container } from "./container"

export function createApp(
	sql: SQL,
	auth: AuthProvider = defaultAuth,
	statusDeps: StatusRouteDeps = {},
): Hono {
	const app = new Hono({ strict: false })
	app.onError(onError)
	app.notFound(notFound)
	app.use("*", corsAndOriginGuard)
	app.route("/", createPublicRoutes(sql, auth))
	app.route("/", createJoinPreviewRoutes(sql))
	app.use("/api/*", requireSession(sql, auth))
	app.route("/", createWalletRoutes(sql))
	app.route("/", createAccountRoutes(sql))
	// Agreement router before the broad rooms catch-all: exact paths win by registration order.
	app.route("/", createAgreementRoutes(sql))
	// Pause router before rooms: rooms.ts catches /api/rooms/:id/* broadly.
	app.route("/", createRoomStatusRoutes(sql, statusDeps))
	app.route("/", createRoomRoutes(sql))
	app.route("/", createJoinAcceptRoutes(sql))
	app.route("/", createEventRoutes(sql))
	app.route("/", createWithdrawalRoutes(sql))
	app.route("/", createDepositRoutes(sql))
	return app
}

export function buildApp(container: Container): Hono {
	return createApp(container.sql, container.auth)
}
