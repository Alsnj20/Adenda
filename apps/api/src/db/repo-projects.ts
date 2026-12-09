import type { SQL } from "bun"
import { sha256Hex } from "../lib/hash"
import { toIso } from "./index"
import { listDisputes } from "./repo-disputes"
import { listAmendments, listNodes } from "./repo-nodes"
import type { ProjectBundle, ProjectMeta } from "./types"

interface ProjectRow {
	pid: number | string
	name: string
	client: string
	description: string
	meta_hash: string
	created_at: Date | string
	updated_at: Date | string
}

function mapProject(row: ProjectRow): ProjectMeta {
	return {
		pid: Number(row.pid),
		name: row.name,
		client: row.client,
		description: row.description ?? "",
		metaHash: row.meta_hash,
		createdAt: toIso(row.created_at),
		updatedAt: toIso(row.updated_at),
	}
}

export async function countProjects(sql: SQL): Promise<number> {
	const rows = await sql`SELECT COUNT(*)::int AS count FROM projects_meta`
	return Number(
		(rows[0] as { count?: number | string } | undefined)?.count ?? 0,
	)
}

export async function listProjects(sql: SQL): Promise<ProjectMeta[]> {
	const rows = (await sql`
		SELECT pid, name, client, description, meta_hash, created_at, updated_at
		FROM projects_meta
		ORDER BY pid ASC
	`) as ProjectRow[]
	return rows.map(mapProject)
}

export async function getProject(
	sql: SQL,
	pid: number,
): Promise<ProjectMeta | null> {
	const rows = (await sql`
		SELECT pid, name, client, description, meta_hash, created_at, updated_at
		FROM projects_meta
		WHERE pid = ${pid}
	`) as ProjectRow[]
	return rows[0] ? mapProject(rows[0]) : null
}

export async function upsertProject(
	sql: SQL,
	input: {
		pid: number
		name: string
		client: string
		description?: string
		metaHash?: string
	},
): Promise<ProjectMeta> {
	const description = input.description ?? ""
	const metaHash =
		input.metaHash ??
		sha256Hex({
			pid: input.pid,
			name: input.name,
			client: input.client,
			description,
		})
	const rows = (await sql`
		INSERT INTO projects_meta (pid, name, client, description, meta_hash)
		VALUES (${input.pid}, ${input.name}, ${input.client}, ${description}, ${metaHash})
		ON CONFLICT (pid) DO UPDATE SET
			name = EXCLUDED.name,
			client = EXCLUDED.client,
			description = EXCLUDED.description,
			meta_hash = EXCLUDED.meta_hash,
			updated_at = now()
		RETURNING pid, name, client, description, meta_hash, created_at, updated_at
	`) as ProjectRow[]
	if (!rows[0]) throw new Error(`Failed to persist project ${input.pid}`)
	return mapProject(rows[0])
}

export async function getBundle(
	sql: SQL,
	pid: number,
	publicPid = pid,
): Promise<ProjectBundle> {
	const [project, nodes, amendments, disputes] = await Promise.all([
		getProject(sql, pid),
		listNodes(sql, pid),
		listAmendments(sql, pid),
		listDisputes(sql, pid),
	])
	return {
		version: 1,
		project: project && { ...project, pid: publicPid },
		nodes: nodes.map((node) => ({ ...node, pid: publicPid })),
		amendments: amendments.map((amendment) => ({
			...amendment,
			pid: publicPid,
		})),
		disputes: disputes.map((dispute) => ({ ...dispute, pid: publicPid })),
	}
}
