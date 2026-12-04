import type { SQL } from "bun"
import { sha256Hex } from "../lib/hash"
import { toIso } from "./index"
import type { AmendmentMeta, NodeMeta } from "./types"

interface NodeRow {
	pid: number | string
	nid: number | string
	title: string
	description: string
	evidence_uris: unknown
	meta_hash: string
}

interface AmendmentRow {
	pid: number | string
	aid: number | string
	title: string
	rationale: string
	meta_hash: string
	created_at: Date | string
}

function parseEvidenceUris(raw: unknown): string[] {
	if (Array.isArray(raw)) {
		return raw.filter((item): item is string => typeof item === "string")
	}
	if (typeof raw === "string") {
		try {
			const parsed = JSON.parse(raw)
			if (Array.isArray(parsed)) {
				return parsed.filter((item): item is string => typeof item === "string")
			}
		} catch {
			return []
		}
	}
	return []
}

function mapNode(row: NodeRow): NodeMeta {
	return {
		pid: Number(row.pid),
		nid: Number(row.nid),
		title: row.title,
		description: row.description ?? "",
		evidenceURIs: parseEvidenceUris(row.evidence_uris),
		metaHash: row.meta_hash,
	}
}

function mapAmendment(row: AmendmentRow): AmendmentMeta {
	return {
		pid: Number(row.pid),
		aid: Number(row.aid),
		title: row.title,
		rationale: row.rationale ?? "",
		metaHash: row.meta_hash,
		createdAt: toIso(row.created_at),
	}
}

export async function listNodes(sql: SQL, pid: number): Promise<NodeMeta[]> {
	const rows = (await sql`
		SELECT pid, nid, title, description, evidence_uris, meta_hash
		FROM nodes_meta
		WHERE pid = ${pid}
		ORDER BY nid ASC
	`) as NodeRow[]
	return rows.map(mapNode)
}

export async function upsertNode(
	sql: SQL,
	input: {
		pid: number
		nid: number
		title: string
		description?: string
		evidenceURIs?: string[]
	},
): Promise<NodeMeta> {
	const description = input.description ?? ""
	const evidenceURIs = input.evidenceURIs ?? []
	const metaHash = sha256Hex({
		pid: input.pid,
		nid: input.nid,
		title: input.title,
		description,
		evidenceURIs,
	})
	const evidenceJson = JSON.stringify(evidenceURIs)
	const rows = (await sql`
		INSERT INTO nodes_meta (pid, nid, title, description, evidence_uris, meta_hash)
		VALUES (${input.pid}, ${input.nid}, ${input.title}, ${description}, ${evidenceJson}::jsonb, ${metaHash})
		ON CONFLICT (pid, nid) DO UPDATE SET
			title = EXCLUDED.title,
			description = EXCLUDED.description,
			evidence_uris = EXCLUDED.evidence_uris,
			meta_hash = EXCLUDED.meta_hash
		RETURNING pid, nid, title, description, evidence_uris, meta_hash
	`) as NodeRow[]
	if (!rows[0])
		throw new Error(`Failed to persist node ${input.pid}:${input.nid}`)
	return mapNode(rows[0])
}

export async function listAmendments(
	sql: SQL,
	pid: number,
): Promise<AmendmentMeta[]> {
	const rows = (await sql`
		SELECT pid, aid, title, rationale, meta_hash, created_at
		FROM amendments_meta
		WHERE pid = ${pid}
		ORDER BY aid ASC
	`) as AmendmentRow[]
	return rows.map(mapAmendment)
}

export async function upsertAmendment(
	sql: SQL,
	input: { pid: number; aid: number; title: string; rationale?: string },
): Promise<AmendmentMeta> {
	const rationale = input.rationale ?? ""
	const metaHash = sha256Hex({
		pid: input.pid,
		aid: input.aid,
		title: input.title,
		rationale,
	})
	const rows = (await sql`
		INSERT INTO amendments_meta (pid, aid, title, rationale, meta_hash)
		VALUES (${input.pid}, ${input.aid}, ${input.title}, ${rationale}, ${metaHash})
		ON CONFLICT (pid, aid) DO UPDATE SET
			title = EXCLUDED.title,
			rationale = EXCLUDED.rationale,
			meta_hash = EXCLUDED.meta_hash
		RETURNING pid, aid, title, rationale, meta_hash, created_at
	`) as AmendmentRow[]
	if (!rows[0])
		throw new Error(`Failed to persist amendment ${input.pid}:${input.aid}`)
	return mapAmendment(rows[0])
}
