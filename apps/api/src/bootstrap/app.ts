import { Hono } from "hono";
import { cors } from "hono/cors";
import { registerRoutes } from "../http/routes";
import { requireWallet } from "../auth/middleware";
import { notFound, onError } from "../http/errors";
import type { Container } from "./container";

export function buildApp(container: Container): Hono {
	const app = new Hono();
	if (container.env.CORS_ORIGIN === "*") {
		app.use("/api/*", cors({ origin: "*" }));
	} else {
		const origins = container.env.CORS_ORIGIN.split(",")
			.map((o) => o.trim())
			.filter((o) => o.length > 0);
		app.use("/api/*", cors({ origin: origins.length > 0 ? origins : "*", credentials: true }));
	}
	app.use("/api/*", requireWallet());
	app.onError(onError);
	app.notFound((c) => notFound(c));
	registerRoutes(app, container.sql);
	return app;
}
