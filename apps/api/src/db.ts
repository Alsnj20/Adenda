import { Database } from "bun:sqlite"
import { mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"

export type DisputeAction = "deliver" | "dispute" | "resolve"

export interface ProjectMeta {
	pid: number
	name: string
	client: string
	description: string
	createdAt: string
	updatedAt: string
}

export interface NodeMeta {
	pid: number
	nid: number
	title: string
	description: string
	evidenceURIs: string[]
}

export interface AmendmentMeta {
	pid: number
	aid: number
	title: string
	rationale: string
	createdAt: string
}

export interface DisputeLog {
	id: number
	pid: number
	nid: number
	actor: string
	action: DisputeAction
	note: string
	evidenceUri: string
	createdAt: string
}

export interface ProjectBundle {
	version: 1
	project: ProjectMeta | null
	nodes: NodeMeta[]
	amendments: AmendmentMeta[]
	disputes: DisputeLog[]
}

interface SeedProject {
	pid: number
	name: string
	client: string
	description: string
	createdAt: string
	nodes: Array<{
		nid: number
		title: string
		description: string
		evidenceURIs: string[]
	}>
	amendments: Array<{
		aid: number
		title: string
		rationale: string
		createdAt: string
	}>
}

/**
 * Canonical 4 demo projects matching `apps/app/src/lib/adenda-meta.ts`.
 */
export const CANONICAL_SEED_PROJECTS: SeedProject[] = [
	{
		pid: 1,
		name: "AndesTech — Portal Minero",
		client: "Minera del Sur S.A.",
		description:
			"Plataforma de monitoreo operativo y reportería en tiempo real para faenas mineras.",
		createdAt: "2026-11-29T00:00:00.000Z",
		nodes: [
			{
				nid: 1,
				title: "Datos",
				description: "Ingesta ETL, modelo de telemetría y API de consultas ($4,000).",
				evidenceURIs: [],
			},
			{
				nid: 2,
				title: "Diseño UI",
				description: "Sistema de diseño y pantallas operativas del portal ($3,000).",
				evidenceURIs: [],
			},
			{
				nid: 3,
				title: "Auditoría",
				description: "Auditoría de seguridad, pruebas de carga y QA integral ($3,000).",
				evidenceURIs: [],
			},
			{
				nid: 4,
				title: "Redacción",
				description: "Manual operativo y documentación técnica independiente ($1,500).",
				evidenceURIs: [],
			},
		],
		amendments: [
			{
				aid: 1,
				title: "Adenda #1 · v1→v2 — Módulo reportes PDF",
				rationale:
					"El cliente solicita agregar exportación de reportes PDF regulatorios con impacto en Datos (+$1,000), Diseño UI (+$600) y Auditoría (+$400).",
				createdAt: "2026-11-29T00:00:00.000Z",
			},
		],
	},
	{
		pid: 2,
		name: "SolarGrid — Parque Fotovoltaico Atacama",
		client: "Energía Atacama SpA",
		description:
			"Ingeniería eléctrica, montaje de inversores y certificación SEC para planta solar de 12 MW en Atacama.",
		createdAt: "2026-11-29T00:00:00.000Z",
		nodes: [
			{
				nid: 1,
				title: "Ingeniería Eléctrica",
				description: "Diseño unilineal, estudio de cortocircuito y planos de interconexión.",
				evidenceURIs: [],
			},
			{
				nid: 2,
				title: "Inversores y Montaje",
				description: "Suministro e instalación de inversores trifásicos y tableros DC/AC.",
				evidenceURIs: [],
			},
			{
				nid: 3,
				title: "Certificación SEC",
				description: "Pruebas de puesta en servicio e inscripción TE4 ante la SEC.",
				evidenceURIs: [],
			},
		],
		amendments: [
			{
				aid: 1,
				title: "Adenda #1 · Ampliación Subestación +$2,500",
				rationale:
					"Ampliación de celda de media tensión y protecciones adicionales en la subestación (+$2,500 USDC).",
				createdAt: "2026-11-29T00:00:00.000Z",
			},
		],
	},
	{
		pid: 3,
		name: "BioLab — Plataforma Genómica",
		client: "BioLab Diagnostics S.A.",
		description:
			"Pipeline de secuenciación NGS, análisis bioinformático con IA y validación clínica certificada.",
		createdAt: "2026-11-29T00:00:00.000Z",
		nodes: [
			{
				nid: 1,
				title: "Secuenciación NGS",
				description: "Ingesta de lecturas FASTQ, control de calidad y alineamiento de genoma.",
				evidenceURIs: [],
			},
			{
				nid: 2,
				title: "Pipeline IA",
				description: "Modelo de clasificación de variantes patogénicas y panel de interpretación.",
				evidenceURIs: [],
			},
			{
				nid: 3,
				title: "Validación Clínica",
				description: "Validación cruzada con cohortes de referencia y auditoría de trazabilidad.",
				evidenceURIs: [],
			},
		],
		amendments: [],
	},
	{
		pid: 4,
		name: "AgroChain — Trazabilidad Café",
		client: "Cooperativa Cafetalera Andina",
		description:
			"Red de sensores IoT en fincas de origen, registro inmutable en Soroban y aplicación móvil para exportadores.",
		createdAt: "2026-11-29T00:00:00.000Z",
		nodes: [
			{
				nid: 1,
				title: "Sensores IoT",
				description: "Despliegue de nodos de humedad, temperatura y geolocalización de lotes.",
				evidenceURIs: [],
			},
			{
				nid: 2,
				title: "Backend Soroban",
				description: "Indexación de eventos de cosecha, certificaciones de origen y API REST.",
				evidenceURIs: [],
			},
			{
				nid: 3,
				title: "App Móvil",
				description: "Aplicación para productores y compradores con escaneo QR de lotes.",
				evidenceURIs: [],
			},
		],
		amendments: [],
	},
]

const DEFAULT_DB_PATH = resolve(import.meta.dir, "../data/adenda.db")

interface ProjectRow {
	pid: number
	name: string
	client: string
	description: string
	created_at: string
	updated_at: string
}

interface NodeRow {
	pid: number
	nid: number
	title: string
	description: string
	evidence_uris: string
}

interface AmendmentRow {
	pid: number
	aid: number
	title: string
	rationale: string
	created_at: string
}

interface DisputeRow {
	id: number
	pid: number
	nid: number
	actor: string
	action: string
	note: string
	evidence_uri: string
	created_at: string
}

function parseEvidenceUris(raw: string): string[] {
	try {
		const parsed = JSON.parse(raw)
		if (Array.isArray(parsed)) {
			return parsed.filter((item): item is string => typeof item === "string")
		}
		return []
	} catch {
		return []
	}
}

function mapProjectRow(row: ProjectRow): ProjectMeta {
	return {
		pid: row.pid,
		name: row.name,
		client: row.client,
		description: row.description ?? "",
		createdAt: row.created_at,
		updatedAt: row.updated_at,
	}
}

function mapNodeRow(row: NodeRow): NodeMeta {
	return {
		pid: row.pid,
		nid: row.nid,
		title: row.title,
		description: row.description ?? "",
		evidenceURIs: parseEvidenceUris(row.evidence_uris),
	}
}

function mapAmendmentRow(row: AmendmentRow): AmendmentMeta {
	return {
		pid: row.pid,
		aid: row.aid,
		title: row.title,
		rationale: row.rationale ?? "",
		createdAt: row.created_at,
	}
}

function mapDisputeRow(row: DisputeRow): DisputeLog {
	const action: DisputeAction =
		row.action === "deliver" || row.action === "dispute" || row.action === "resolve"
			? row.action
			: "deliver"
	return {
		id: row.id,
		pid: row.pid,
		nid: row.nid,
		actor: row.actor,
		action,
		note: row.note,
		evidenceUri: row.evidence_uri ?? "",
		createdAt: row.created_at,
	}
}

export interface AdendaDb {
	readonly sqlite: Database
	close(): void
	countProjects(): number
	listProjects(): ProjectMeta[]
	getProject(pid: number): ProjectMeta | null
	upsertProject(input: {
		pid: number
		name: string
		client: string
		description?: string
		createdAt?: string
	}): ProjectMeta
	listNodes(pid: number): NodeMeta[]
	upsertNode(input: {
		pid: number
		nid: number
		title: string
		description?: string
		evidenceURIs?: string[]
	}): NodeMeta
	listAmendments(pid: number): AmendmentMeta[]
	upsertAmendment(input: {
		pid: number
		aid: number
		title: string
		rationale?: string
		createdAt?: string
	}): AmendmentMeta
	listDisputes(pid: number): DisputeLog[]
	addDispute(input: {
		pid: number
		nid: number
		actor: string
		action: DisputeAction
		note: string
		evidenceUri?: string
		createdAt?: string
	}): DisputeLog
	getBundle(pid: number): ProjectBundle
}

export function createDb(dbPath: string = DEFAULT_DB_PATH): AdendaDb {
	if (dbPath !== ":memory:") {
		mkdirSync(dirname(dbPath), { recursive: true })
	}

	const sqlite = new Database(dbPath, { create: true })
	if (dbPath !== ":memory:") {
		sqlite.exec("PRAGMA journal_mode = WAL;")
	}

	sqlite.exec(`
		CREATE TABLE IF NOT EXISTS projects_meta (
			pid INTEGER PRIMARY KEY,
			name TEXT NOT NULL,
			client TEXT NOT NULL,
			description TEXT DEFAULT '',
			created_at TEXT NOT NULL,
			updated_at TEXT NOT NULL
		);

		CREATE TABLE IF NOT EXISTS nodes_meta (
			pid INTEGER NOT NULL,
			nid INTEGER NOT NULL,
			title TEXT NOT NULL,
			description TEXT DEFAULT '',
			evidence_uris TEXT DEFAULT '[]',
			PRIMARY KEY (pid, nid)
		);

		CREATE TABLE IF NOT EXISTS amendments_meta (
			pid INTEGER NOT NULL,
			aid INTEGER NOT NULL,
			title TEXT NOT NULL,
			rationale TEXT DEFAULT '',
			created_at TEXT NOT NULL,
			PRIMARY KEY (pid, aid)
		);

		CREATE TABLE IF NOT EXISTS dispute_logs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			pid INTEGER NOT NULL,
			nid INTEGER NOT NULL,
			actor TEXT NOT NULL,
			action TEXT NOT NULL,
			note TEXT NOT NULL,
			evidence_uri TEXT DEFAULT '',
			created_at TEXT NOT NULL
		);

		CREATE INDEX IF NOT EXISTS idx_dispute_logs_pid_nid
			ON dispute_logs (pid, nid, id);
	`)

	const countRow = sqlite.query<{ count: number }, []>(
		"SELECT COUNT(*) AS count FROM projects_meta",
	).get()

	if (!countRow || countRow.count === 0) {
		const insertProject = sqlite.prepare(`
			INSERT OR IGNORE INTO projects_meta (pid, name, client, description, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?)
		`)
		const insertNode = sqlite.prepare(`
			INSERT OR IGNORE INTO nodes_meta (pid, nid, title, description, evidence_uris)
			VALUES (?, ?, ?, ?, ?)
		`)
		const insertAmendment = sqlite.prepare(`
			INSERT OR IGNORE INTO amendments_meta (pid, aid, title, rationale, created_at)
			VALUES (?, ?, ?, ?, ?)
		`)

		const seedAll = sqlite.transaction(() => {
			for (const preset of CANONICAL_SEED_PROJECTS) {
				insertProject.run(
					preset.pid,
					preset.name,
					preset.client,
					preset.description,
					preset.createdAt,
					preset.createdAt,
				)
				for (const node of preset.nodes) {
					insertNode.run(
						preset.pid,
						node.nid,
						node.title,
						node.description,
						JSON.stringify(node.evidenceURIs),
					)
				}
				for (const amendment of preset.amendments) {
					insertAmendment.run(
						preset.pid,
						amendment.aid,
						amendment.title,
						amendment.rationale,
						amendment.createdAt,
					)
				}
			}
		})
		seedAll()
	}

	const qCountProjects = sqlite.query<{ count: number }, []>(
		"SELECT COUNT(*) AS count FROM projects_meta",
	)
	const qListProjects = sqlite.query<ProjectRow, []>(
		"SELECT pid, name, client, description, created_at, updated_at FROM projects_meta ORDER BY pid ASC",
	)
	const qGetProject = sqlite.query<ProjectRow, [number]>(
		"SELECT pid, name, client, description, created_at, updated_at FROM projects_meta WHERE pid = ?",
	)
	const qUpsertProject = sqlite.prepare(`
		INSERT INTO projects_meta (pid, name, client, description, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT(pid) DO UPDATE SET
			name = excluded.name,
			client = excluded.client,
			description = excluded.description,
			updated_at = excluded.updated_at
	`)
	const qListNodes = sqlite.query<NodeRow, [number]>(
		"SELECT pid, nid, title, description, evidence_uris FROM nodes_meta WHERE pid = ? ORDER BY nid ASC",
	)
	const qGetNode = sqlite.query<NodeRow, [number, number]>(
		"SELECT pid, nid, title, description, evidence_uris FROM nodes_meta WHERE pid = ? AND nid = ?",
	)
	const qUpsertNode = sqlite.prepare(`
		INSERT INTO nodes_meta (pid, nid, title, description, evidence_uris)
		VALUES (?, ?, ?, ?, ?)
		ON CONFLICT(pid, nid) DO UPDATE SET
			title = excluded.title,
			description = excluded.description,
			evidence_uris = excluded.evidence_uris
	`)
	const qListAmendments = sqlite.query<AmendmentRow, [number]>(
		"SELECT pid, aid, title, rationale, created_at FROM amendments_meta WHERE pid = ? ORDER BY aid ASC",
	)
	const qGetAmendment = sqlite.query<AmendmentRow, [number, number]>(
		"SELECT pid, aid, title, rationale, created_at FROM amendments_meta WHERE pid = ? AND aid = ?",
	)
	const qUpsertAmendment = sqlite.prepare(`
		INSERT INTO amendments_meta (pid, aid, title, rationale, created_at)
		VALUES (?, ?, ?, ?, ?)
		ON CONFLICT(pid, aid) DO UPDATE SET
			title = excluded.title,
			rationale = excluded.rationale
	`)
	const qListDisputes = sqlite.query<DisputeRow, [number]>(
		"SELECT id, pid, nid, actor, action, note, evidence_uri, created_at FROM dispute_logs WHERE pid = ? ORDER BY id ASC",
	)
	const qInsertDispute = sqlite.prepare(`
		INSERT INTO dispute_logs (pid, nid, actor, action, note, evidence_uri, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`)
	const qGetDisputeById = sqlite.query<DisputeRow, [number]>(
		"SELECT id, pid, nid, actor, action, note, evidence_uri, created_at FROM dispute_logs WHERE id = ?",
	)

	const api: AdendaDb = {
		sqlite,
		close() {
			sqlite.close()
		},
		countProjects() {
			return qCountProjects.get()?.count ?? 0
		},
		listProjects() {
			return qListProjects.all().map(mapProjectRow)
		},
		getProject(pid: number) {
			const row = qGetProject.get(pid)
			return row ? mapProjectRow(row) : null
		},
		upsertProject(input) {
			const now = new Date().toISOString()
			const existing = qGetProject.get(input.pid)
			const createdAt = existing?.created_at ?? input.createdAt ?? now
			qUpsertProject.run(
				input.pid,
				input.name,
				input.client,
				input.description ?? "",
				createdAt,
				now,
			)
			const updated = qGetProject.get(input.pid)
			if (!updated) {
				throw new Error(`Failed to persist project ${input.pid}`)
			}
			return mapProjectRow(updated)
		},
		listNodes(pid: number) {
			return qListNodes.all(pid).map(mapNodeRow)
		},
		upsertNode(input) {
			qUpsertNode.run(
				input.pid,
				input.nid,
				input.title,
				input.description ?? "",
				JSON.stringify(input.evidenceURIs ?? []),
			)
			const updated = qGetNode.get(input.pid, input.nid)
			if (!updated) {
				throw new Error(`Failed to persist node ${input.pid}:${input.nid}`)
			}
			return mapNodeRow(updated)
		},
		listAmendments(pid: number) {
			return qListAmendments.all(pid).map(mapAmendmentRow)
		},
		upsertAmendment(input) {
			const now = new Date().toISOString()
			const existing = qGetAmendment.get(input.pid, input.aid)
			const createdAt = existing?.created_at ?? input.createdAt ?? now
			qUpsertAmendment.run(
				input.pid,
				input.aid,
				input.title,
				input.rationale ?? "",
				createdAt,
			)
			const updated = qGetAmendment.get(input.pid, input.aid)
			if (!updated) {
				throw new Error(`Failed to persist amendment ${input.pid}:${input.aid}`)
			}
			return mapAmendmentRow(updated)
		},
		listDisputes(pid: number) {
			return qListDisputes.all(pid).map(mapDisputeRow)
		},
		addDispute(input) {
			const createdAt = input.createdAt ?? new Date().toISOString()
			const result = qInsertDispute.run(
				input.pid,
				input.nid,
				input.actor,
				input.action,
				input.note,
				input.evidenceUri ?? "",
				createdAt,
			)
			const insertedId = Number(result.lastInsertRowid)
			const row = qGetDisputeById.get(insertedId)
			if (!row) {
				throw new Error("Failed to insert dispute log")
			}
			return mapDisputeRow(row)
		},
		getBundle(pid: number): ProjectBundle {
			return {
				version: 1,
				project: api.getProject(pid),
				nodes: api.listNodes(pid),
				amendments: api.listAmendments(pid),
				disputes: api.listDisputes(pid),
			}
		},
	}

	return api
}
