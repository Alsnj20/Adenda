import { Hono } from "hono";
import { onError } from "../http/errors";
import { createApp as createWorkflow } from "../workflow";
import type { Container } from "./container";

export function buildApp(container: Container): Hono {
	const app = new Hono();
	app.onError(onError);
	const workflow = createWorkflow(container.sql);
	app.all("*", (context) => workflow.fetch(context.req.raw));
	return app;
}
