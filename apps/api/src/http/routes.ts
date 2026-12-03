import type { SQL } from "bun"
import { Hono } from "hono"
import { cors } from "hono/cors"
import { z } from "zod"
import { depositStatusSchema, disputeActionSchema } from "@adenda/contracts"
import { loadEnv } from "../lib/env"
import { AdendaApiError, notFound, onError } from "./errors"
import {
	insertDispute,
	listBellDeposits,
	upsertBellDeposit,
} from "../db/repo-disputes"
import { upsertAmendment, upsertNode } from "../db/repo-nodes"
import {
	countProjects,
	getBundle,
	listProjects,
	upsertProject,
} from "../db/repo-projects"
import { handleReportPdf } from "./route-report"

const metaBodySchema = z.object({
	name: z
		.string({ error: "El campo 'name' es obligatorio y debe ser un texto." })
		.trim()
		.min(1, {
			error: "Los campos 'name' y 'client' son obligatorios.",
		}),
	client: z
		.string({ error: "El campo 'client' es obligatorio y debe ser un texto." })
		.trim()
		.min(1, {
			error: "Los campos 'name' y 'client' son obligatorios.",
		}),
	description: z
		.string({ error: "El campo 'description' debe ser un texto." })
		.optional()
		.default(""),
})

const nodeBodySchema = z.object({
	title: z
		.string({ error: "El campo 'title' es obligatorio y debe ser un texto." })
		.trim()
		.min(1, {
			error: "El campo 'title' es obligatorio.",
		}),
	description: z
		.string({ error: "El campo 'description' debe ser un texto." })
		.optional()
		.default(""),
	evidenceURIs: z
		.array(z.unknown(), {
			error: "El campo 'evidenceURIs' debe ser una lista.",
		})
		.optional()
		.default([]),
})

const amendmentBodySchema = z.object({
	title: z
		.string({ error: "El campo 'title' es obligatorio y debe ser un texto." })
		.trim()
		.min(1, {
			error: "El campo 'title' es obligatorio.",
		}),
	rationale: z
		.string({ error: "El campo 'rationale' debe ser un texto." })
		.optional()
		.default(""),
})

const disputeBodySchema = z.object({
	actor: z
		.string({ error: "El campo 'actor' es obligatorio y debe ser un texto." })
		.trim()
		.min(1, {
			error: "Los campos 'actor' y 'note' son obligatorios.",
		}),
	note: z
		.string({ error: "El campo 'note' es obligatorio y debe ser un texto." })
		.trim()
		.min(1, {
			error: "Los campos 'actor' y 'note' son obligatorios.",
		}),
	action: disputeActionSchema,
	evidenceUri: z
		.string({ error: "El campo 'evidenceUri' debe ser un texto." })
		.optional()
		.default(""),
})

const depositBodySchema = z.object({
	txHash: z
		.string({ error: "El campo 'txHash' es obligatorio." })
		.trim()
		.min(1, {
			error:
				"Depósito inválido: revisa txHash, muxId, sender, ledger y amountStroops.",
		}),
	muxId: z.string({ error: "El campo 'muxId' es obligatorio." }).trim().min(1, {
		error:
			"Depósito inválido: revisa txHash, muxId, sender, ledger y amountStroops.",
	}),
	sender: z
		.string({ error: "El campo 'sender' es obligatorio." })
		.trim()
		.min(1, {
			error:
				"Depósito inválido: revisa txHash, muxId, sender, ledger y amountStroops.",
		}),
	ledger: z
		.number({ error: "El campo 'ledger' debe ser un número entero." })
		.int({
			error:
				"Depósito inválido: revisa txHash, muxId, sender, ledger y amountStroops.",
		}),
	aid: z
		.number({ error: "El campo 'aid' debe ser un número entero." })
		.int()
		.optional()
		.default(0),
	amountStroops: z
		.string({ error: "El campo 'amountStroops' debe ser un texto numérico." })
		.trim()
		.regex(/^\d+$/, {
			error:
				"Depósito inválido: revisa txHash, muxId, sender, ledger y amountStroops.",
		}),
	status: depositStatusSchema.default("detected"),
})

function badRequest(message: string): AdendaApiError {
	return new AdendaApiError(400, message)
}

function parseIdParam(raw: string | undefined, name: string): number {
	if (!raw || !/^\d+$/.test(raw))
		throw badRequest(`Parámetro '${name}' inválido: debe ser un entero.`)
	const n = Number(raw)
	if (!Number.isSafeInteger(n))
		throw badRequest(`Parámetro '${name}' inválido: debe ser un entero.`)
	return n
}

async function readJsonBody(c: {
	req: { text(): Promise<string> }
}): Promise<unknown> {
	const text = await c.req.text()
	if (!text.trim()) throw badRequest("Se requiere un cuerpo JSON.")
	try {
		return JSON.parse(text)
	} catch {
		throw badRequest("Cuerpo JSON inválido.")
	}
}

function parseBody<T>(schema: z.ZodType<T>, data: unknown): T {
	const result = schema.safeParse(data)
	if (!result.success) {
		const first = result.error.issues[0]
		throw badRequest(first ? first.message : "Solicitud inválida.")
	}
	return result.data
}

export function registerRoutes(app: Hono, sql: SQL): Hono {
	app.get("/api/health", async (c) => {
		return c.json({
			ok: true,
			db: "postgres",
			projects: await countProjects(sql),
		})
	})

	app.get("/api/projects", async (c) => {
		return c.json({ projects: await listProjects(sql) })
	})

	app.get("/api/projects/:pid/bundle", async (c) => {
		const pid = parseIdParam(c.req.param("pid"), "pid")
		return c.json(await getBundle(sql, pid))
	})

	app.put("/api/projects/:pid/meta", async (c) => {
		const pid = parseIdParam(c.req.param("pid"), "pid")
		const body = parseBody(metaBodySchema, await readJsonBody(c))
		const project = await upsertProject(sql, {
			pid,
			name: body.name,
			client: body.client,
			description: body.description,
		})
		return c.json({ ok: true, project })
	})
	app.put("/api/projects/:pid/nodes/:nid", async (c) => {
		const pid = parseIdParam(c.req.param("pid"), "pid")
		const nid = parseIdParam(c.req.param("nid"), "nid")
		const body = parseBody(nodeBodySchema, await readJsonBody(c))
		const node = await upsertNode(sql, {
			pid,
			nid,
			title: body.title,
			description: body.description,
			evidenceURIs: body.evidenceURIs.filter(
				(u): u is string => typeof u === "string",
			),
		})
		return c.json({ ok: true, node })
	})

	app.put("/api/projects/:pid/amendments/:aid", async (c) => {
		const pid = parseIdParam(c.req.param("pid"), "pid")
		const aid = parseIdParam(c.req.param("aid"), "aid")
		const body = parseBody(amendmentBodySchema, await readJsonBody(c))
		const amendment = await upsertAmendment(sql, {
			pid,
			aid,
			title: body.title,
			rationale: body.rationale,
		})
		return c.json({ ok: true, amendment })
	})

	app.post("/api/projects/:pid/nodes/:nid/disputes", async (c) => {
		const pid = parseIdParam(c.req.param("pid"), "pid")
		const nid = parseIdParam(c.req.param("nid"), "nid")
		const body = parseBody(disputeBodySchema, await readJsonBody(c))
		const dispute = await insertDispute(sql, {
			pid,
			nid,
			actor: body.actor,
			action: body.action,
			note: body.note,
			evidenceUri: body.evidenceUri,
		})
		return c.json({ ok: true, dispute }, 201)
	})

	app.get("/api/projects/:pid/deposits", async (c) => {
		const pid = parseIdParam(c.req.param("pid"), "pid")
		return c.json({ deposits: await listBellDeposits(sql, pid) })
	})

	app.post("/api/projects/:pid/deposits", async (c) => {
		const pid = parseIdParam(c.req.param("pid"), "pid")
		const body = parseBody(depositBodySchema, await readJsonBody(c))
		if (
			body.amountStroops === "0" ||
			!Number.isSafeInteger(body.ledger) ||
			!Number.isSafeInteger(body.aid)
		) {
			throw badRequest(
				"Depósito inválido: revisa txHash, muxId, sender, ledger y amountStroops.",
			)
		}
		const deposit = await upsertBellDeposit(sql, {
			txHash: body.txHash,
			ledger: body.ledger,
			pid,
			aid: body.aid,
			muxId: body.muxId,
			sender: body.sender,
			amountStroops: body.amountStroops,
			status: body.status,
		})
		return c.json({ ok: true, deposit }, 201)
	})

	app.get("/api/projects/:pid/report.pdf", async (c) => {
		const pid = parseIdParam(c.req.param("pid"), "pid")
		return handleReportPdf(sql, c.req.raw, new URL(c.req.url), pid)
	})
	app.post("/api/projects/:pid/report.pdf", async (c) => {
		const pid = parseIdParam(c.req.param("pid"), "pid")
		return handleReportPdf(sql, c.req.raw, new URL(c.req.url), pid)
	})

	return app
}

export function createApp(sql: SQL): Hono {
	const env = loadEnv()
	const app = new Hono()
	if (env.CORS_ORIGIN === "*") {
		app.use("/api/*", cors({ origin: "*" }))
	} else {
		const origins = env.CORS_ORIGIN.split(",")
			.map((o) => o.trim())
			.filter((o) => o.length > 0)
		app.use(
			"/api/*",
			cors({ origin: origins.length > 0 ? origins : "*", credentials: true }),
		)
	}
	app.onError(onError)
	app.notFound((c) => notFound(c))
	registerRoutes(app, sql)
	return app
}
