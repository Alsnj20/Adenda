import type { SQL } from "bun";
import { Hono } from "hono";
import { auth as defaultAuth } from "../auth";
import { requireSession, type AuthProvider } from "../http/auth-middleware";
import { corsAndOriginGuard } from "../http/context";
import { notFound, onError } from "../http/errors";
import { createAccountRoutes } from "../routes/accounts";
import { createEventRoutes } from "../routes/events";
import { createJoinAcceptRoutes, createJoinPreviewRoutes } from "../routes/join";
import { createPublicRoutes } from "../routes/public";
import { createRoomRoutes } from "../routes/rooms";
import { createWalletRoutes } from "../routes/wallets";
import type { Container } from "./container";

export function createApp(sql: SQL, auth: AuthProvider = defaultAuth): Hono {
	const app = new Hono({ strict: false });
	app.onError(onError);
	app.notFound(notFound);
	app.use("*", corsAndOriginGuard);
	app.route("/", createPublicRoutes(sql, auth));
	app.route("/", createJoinPreviewRoutes(sql));
	app.use("/api/*", requireSession(sql, auth));
	app.route("/", createWalletRoutes(sql));
	app.route("/", createAccountRoutes(sql));
	app.route("/", createRoomRoutes(sql));
	app.route("/", createJoinAcceptRoutes(sql));
	app.route("/", createEventRoutes(sql));
	return app;
}

export function buildApp(container: Container): Hono {
	return createApp(container.sql, container.auth);
}
