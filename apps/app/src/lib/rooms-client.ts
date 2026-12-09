import type { DisputeAction } from "@adenda/contracts/disputes"
import { getApiBaseUrl } from "./adenda-api"
import {
	type AmendmentMeta,
	getProjectMeta,
	type NodeMeta,
	type ProjectMeta,
	setAmendmentMeta,
	setNodeMeta,
	setProjectMeta,
} from "./adenda-meta"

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

export interface ApiProjectBundle {
	version: 1
	project: ProjectMeta | null
	nodes: NodeMeta[]
	amendments: AmendmentMeta[]
	disputes: DisputeLog[]
}

export interface BellDepositRecord {
	id?: number
	pid: number
	txHash: string
	ledger: number
	aid?: number | null
	muxId?: string
	sender: string
	amountStroops: string
	status: "detected" | "claimed" | "failed" | "review" | "refunded"
	createdAt?: string
}

interface RoomListEntry {
	project_id: string
	name: string
	chain_project_id: string | null
	contract_id: string | null
	status: string
	created_at: string
	role: string | null
}

const roomIdCache = new Map<number, string>()

/**
 * Resolve a numeric Stellar chain project id to its rooms UUID via
 * `GET /api/projects` (which lists rooms incl. `chain_project_id`).
 * Returns null when offline or when no room tracks this chain project.
 */
export async function resolveRoomByChainPid(
	pid: number,
): Promise<string | null> {
	const cached = roomIdCache.get(pid)
	if (cached) return cached
	try {
		const res = await fetch(`${getApiBaseUrl()}/api/projects`, {
			credentials: "include",
			headers: { Accept: "application/json" },
		})
		if (!res.ok) return null
		const data = (await res.json()) as { projects?: RoomListEntry[] }
		const list = Array.isArray(data?.projects) ? data.projects : []
		for (const entry of list) {
			if (
				entry?.chain_project_id != null &&
				Number(entry.chain_project_id) === pid &&
				typeof entry.project_id === "string"
			) {
				roomIdCache.set(pid, entry.project_id)
			}
		}
		return roomIdCache.get(pid) ?? null
	} catch {
		return null
	}
}

export function clearRoomCache(): void {
	roomIdCache.clear()
}

/**
 * Fetches the room bundle for a chain project. On success the server payload
 * overwrites the local TTL cache (server wins on read — see THE RULE in
 * `adenda-meta.ts`); on failure it returns null and readers fall back to
 * local data (offline fallback).
 */
export async function fetchRoomBundle(
	pid: number,
): Promise<ApiProjectBundle | null> {
	try {
		const roomId = await resolveRoomByChainPid(pid)
		if (!roomId) return null
		const res = await fetch(`${getApiBaseUrl()}/api/rooms/${roomId}/bundle`, {
			credentials: "include",
			headers: { Accept: "application/json" },
		})
		if (!res.ok) return null
		const data = (await res.json()) as Partial<ApiProjectBundle>
		if (!data || typeof data !== "object") return null
		const bundle: ApiProjectBundle = {
			version: 1,
			project: data.project ?? null,
			nodes: Array.isArray(data.nodes) ? data.nodes : [],
			amendments: Array.isArray(data.amendments) ? data.amendments : [],
			disputes: Array.isArray(data.disputes) ? data.disputes : [],
		}
		if (bundle.project) setProjectMeta(bundle.project)
		for (const node of bundle.nodes) setNodeMeta(node)
		for (const amendment of bundle.amendments) setAmendmentMeta(amendment)
		return bundle
	} catch {
		return null
	}
}

/**
 * List room-backed project metadata, keyed by chain pid. Entries without a
 * chain project are skipped; local cache fills client/description details the
 * rooms list does not carry.
 */
export async function fetchRoomsProjectsMeta(): Promise<ProjectMeta[]> {
	try {
		const res = await fetch(`${getApiBaseUrl()}/api/projects`, {
			credentials: "include",
			headers: { Accept: "application/json" },
		})
		if (!res.ok) return []
		const data = (await res.json()) as { projects?: RoomListEntry[] }
		const list = Array.isArray(data?.projects) ? data.projects : []
		const out: ProjectMeta[] = []
		for (const entry of list) {
			if (entry?.chain_project_id == null) continue
			const pid = Number(entry.chain_project_id)
			if (!Number.isFinite(pid)) continue
			if (typeof entry.project_id === "string")
				roomIdCache.set(pid, entry.project_id)
			const local = getProjectMeta(pid)
			out.push({
				pid,
				name: entry.name ?? local?.name ?? `Proyecto #${pid}`,
				client: local?.client ?? "",
				description: local?.description ?? "",
				createdAt:
					entry.created_at ?? local?.createdAt ?? new Date().toISOString(),
			})
		}
		return out
	} catch {
		return []
	}
}

export async function saveRoomProjectMeta(
	pid: number,
	meta: Omit<ProjectMeta, "pid"> & { pid?: number },
): Promise<ProjectMeta | null> {
	const full: ProjectMeta = {
		pid,
		name: meta.name,
		client: meta.client,
		description: meta.description,
		createdAt: meta.createdAt || new Date().toISOString(),
	}
	// Always keep local cache warm as fallback
	setProjectMeta(full)

	try {
		const roomId = await resolveRoomByChainPid(pid)
		if (!roomId) return null
		const res = await fetch(`${getApiBaseUrl()}/api/rooms/${roomId}/meta`, {
			method: "PUT",
			credentials: "include",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				name: full.name,
				client: full.client,
				description: full.description ?? "",
			}),
		})
		if (!res.ok) return null
		const data = (await res.json()) as { project?: ProjectMeta }
		if (data?.project) {
			setProjectMeta(data.project)
			return data.project
		}
		return full
	} catch {
		return null
	}
}

export async function saveRoomNodeMeta(
	pid: number,
	nid: number,
	meta: Omit<NodeMeta, "pid" | "nid"> & { pid?: number; nid?: number },
): Promise<NodeMeta | null> {
	const full: NodeMeta = {
		pid,
		nid,
		title: meta.title,
		description: meta.description,
		evidenceURIs: meta.evidenceURIs ?? [],
	}
	setNodeMeta(full)

	try {
		const roomId = await resolveRoomByChainPid(pid)
		if (!roomId) return null
		const res = await fetch(
			`${getApiBaseUrl()}/api/rooms/${roomId}/nodes/${nid}`,
			{
				method: "PUT",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					title: full.title,
					description: full.description ?? "",
					evidenceURIs: full.evidenceURIs ?? [],
				}),
			},
		)
		if (!res.ok) return null
		const data = (await res.json()) as { node?: NodeMeta }
		if (data?.node) {
			setNodeMeta(data.node)
			return data.node
		}
		return full
	} catch {
		return null
	}
}

export async function saveRoomAmendmentMeta(
	pid: number,
	aid: number,
	meta: Omit<AmendmentMeta, "pid" | "aid"> & { pid?: number; aid?: number },
): Promise<AmendmentMeta | null> {
	const full: AmendmentMeta = {
		pid,
		aid,
		title: meta.title,
		rationale: meta.rationale,
		createdAt: meta.createdAt || new Date().toISOString(),
	}
	setAmendmentMeta(full)

	try {
		const roomId = await resolveRoomByChainPid(pid)
		if (!roomId) return null
		const res = await fetch(
			`${getApiBaseUrl()}/api/rooms/${roomId}/amendments/${aid}`,
			{
				method: "PUT",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					title: full.title,
					rationale: full.rationale,
				}),
			},
		)
		if (!res.ok) return null
		const data = (await res.json()) as { amendment?: AmendmentMeta }
		if (data?.amendment) {
			setAmendmentMeta(data.amendment)
			return data.amendment
		}
		return full
	} catch {
		return null
	}
}

export async function addRoomDisputeLog(
	pid: number,
	nid: number,
	entry: {
		actor: string
		action: DisputeAction
		note: string
		evidenceUri?: string
		txHash?: string
	},
): Promise<DisputeLog | null> {
	try {
		const roomId = await resolveRoomByChainPid(pid)
		if (!roomId) return null
		const res = await fetch(
			`${getApiBaseUrl()}/api/rooms/${roomId}/nodes/${nid}/disputes`,
			{
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					actor: entry.actor,
					action: entry.action,
					note: entry.note,
					evidenceUri: entry.evidenceUri ?? "",
					txHash: entry.txHash ?? "",
				}),
			},
		)
		if (!res.ok) return null
		const data = (await res.json()) as { dispute?: DisputeLog }
		return data?.dispute ?? null
	} catch {
		return null
	}
}

export async function fetchRoomDeposits(
	pid: number,
): Promise<BellDepositRecord[]> {
	try {
		const roomId = await resolveRoomByChainPid(pid)
		if (!roomId) return []
		const res = await fetch(`${getApiBaseUrl()}/api/rooms/${roomId}/deposits`, {
			credentials: "include",
			headers: { Accept: "application/json" },
		})
		if (!res.ok) return []
		const data = (await res.json()) as {
			deposits?: Array<{
				txHash: string
				ledger: number
				pid: number
				aid: number | string | null
				muxId?: string
				sender: string
				amountStroops: string
				status: BellDepositRecord["status"]
				detectedAt?: string
			}>
		}
		if (!Array.isArray(data?.deposits)) return []
		return data.deposits.map((dep) => ({
			pid,
			txHash: dep.txHash,
			ledger: Number(dep.ledger),
			aid: dep.aid == null ? null : Number(dep.aid),
			muxId: dep.muxId,
			sender: dep.sender,
			amountStroops: String(dep.amountStroops ?? "0"),
			status: dep.status,
			createdAt: dep.detectedAt,
		}))
	} catch {
		return []
	}
}

export async function downloadRoomReportPdf(pid: number): Promise<void> {
	const roomId = await resolveRoomByChainPid(pid)
	if (!roomId) {
		throw new Error(
			`No se pudo generar el reporte PDF. Este proyecto aún no tiene sala en ${getApiBaseUrl() || window.location.origin}.`,
		)
	}
	const res = await fetch(`${getApiBaseUrl()}/api/rooms/${roomId}/report.pdf`, {
		credentials: "include",
		headers: { Accept: "application/pdf" },
	})

	if (!res.ok) {
		throw new Error(
			`No se pudo generar el reporte PDF (HTTP ${res.status}). Verifica que el backend API esté corriendo en ${getApiBaseUrl() || window.location.origin}.`,
		)
	}

	const blob = await res.blob()
	const url = URL.createObjectURL(blob)
	const link = document.createElement("a")
	link.href = url
	link.download = `adenda-proyecto-${pid}.pdf`
	document.body.appendChild(link)
	link.click()
	link.remove()
	URL.revokeObjectURL(url)
}
