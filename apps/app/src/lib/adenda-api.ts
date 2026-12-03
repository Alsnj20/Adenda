import {
	type Amendment,
	type Project,
	type ProjectDashboard,
} from "./adenda-client"
import {
	type AmendmentMeta,
	type NodeMeta,
	type ProjectMeta,
	setAmendmentMeta,
	setNodeMeta,
	setProjectMeta,
} from "./adenda-meta"

import type { DisputeAction } from "@adenda/contracts/disputes"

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

export interface ReportPdfPayload {
	dashboard?: ProjectDashboard | null
	project?: Project | null
	muxedW?: string | null
	contractId?: string
	amendments?: readonly Amendment[]
}

export function getApiBaseUrl(): string {
	const env = (import.meta.env ?? {}) as Record<string, string | undefined>
	const raw = env.PUBLIC_API_URL?.trim() || ""
	return raw.replace(/\/+$/, "")
}

/**
 * Recursively convert `bigint` values to JSON-safe strings so `JSON.stringify`
 * succeeds cleanly for Soroban dashboard/project/amendment snapshots.
 */
export function serializeForJson(value: unknown): unknown {
	if (typeof value === "bigint") {
		return value.toString()
	}
	if (Array.isArray(value)) {
		return value.map(serializeForJson)
	}
	if (value && typeof value === "object") {
		const out: Record<string, unknown> = {}
		for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
			if (v !== undefined) {
				out[k] = serializeForJson(v)
			}
		}
		return out
	}
	return value
}

export async function fetchProjectBundle(
	pid: number,
): Promise<ApiProjectBundle | null> {
	try {
		const res = await fetch(`${getApiBaseUrl()}/api/projects/${pid}/bundle`, {
			credentials: "include",
			headers: { Accept: "application/json" },
		})
		if (!res.ok) return null
		const data = (await res.json()) as Partial<ApiProjectBundle>
		if (!data || typeof data !== "object") return null
		return {
			version: 1,
			project: data.project ?? null,
			nodes: Array.isArray(data.nodes) ? data.nodes : [],
			amendments: Array.isArray(data.amendments) ? data.amendments : [],
			disputes: Array.isArray(data.disputes) ? data.disputes : [],
		}
	} catch {
		return null
	}
}

export async function fetchAllProjectsMeta(): Promise<ProjectMeta[]> {
	try {
		const res = await fetch(`${getApiBaseUrl()}/api/projects`, {
			credentials: "include",
			headers: { Accept: "application/json" },
		})
		if (!res.ok) return []
		const data = (await res.json()) as { projects?: ProjectMeta[] }
		return Array.isArray(data?.projects) ? data.projects : []
	} catch {
		return []
	}
}

export async function saveProjectMetaApi(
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
		const res = await fetch(`${getApiBaseUrl()}/api/projects/${pid}/meta`, {
			method: "PUT",
			credentials: "include",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				name: full.name,
				client: full.client,
				description: full.description ?? "",
				createdAt: full.createdAt,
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

export async function saveNodeMetaApi(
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
		const res = await fetch(
			`${getApiBaseUrl()}/api/projects/${pid}/nodes/${nid}`,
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

export async function saveAmendmentMetaApi(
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
		const res = await fetch(
			`${getApiBaseUrl()}/api/projects/${pid}/amendments/${aid}`,
			{
				method: "PUT",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					title: full.title,
					rationale: full.rationale,
					createdAt: full.createdAt,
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

export async function addDisputeLogApi(
	pid: number,
	nid: number,
	entry: {
		actor: string
		action: DisputeAction
		note: string
		evidenceUri?: string
	},
): Promise<DisputeLog | null> {
	try {
		const res = await fetch(
			`${getApiBaseUrl()}/api/projects/${pid}/nodes/${nid}/disputes`,
			{
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					actor: entry.actor,
					action: entry.action,
					note: entry.note,
					evidenceUri: entry.evidenceUri ?? "",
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

export interface BellDepositRecord {
	id?: number
	pid: number
	txHash: string
	ledger: number
	aid?: number | null
	muxId?: string
	sender: string
	amountStroops: string
	status: "detected" | "claimed" | "failed"
	createdAt?: string
}

export async function fetchProjectDeposits(
	pid: number,
): Promise<BellDepositRecord[]> {
	try {
		const res = await fetch(`${getApiBaseUrl()}/api/projects/${pid}/deposits`, {
			credentials: "include",
			headers: { Accept: "application/json" },
		})
		if (!res.ok) return []
		const data = (await res.json()) as { deposits?: BellDepositRecord[] }
		return Array.isArray(data?.deposits) ? data.deposits : []
	} catch {
		return []
	}
}

export async function downloadProjectReportPdf(
	pid: number,
	payload: ReportPdfPayload,
): Promise<void> {
	const body = serializeForJson({
		dashboard: payload.dashboard ?? undefined,
		project: payload.project ?? undefined,
		muxedW: payload.muxedW ?? undefined,
		contractId: payload.contractId ?? undefined,
		amendments: payload.amendments ?? undefined,
	})

	const res = await fetch(`${getApiBaseUrl()}/api/projects/${pid}/report.pdf`, {
		method: "POST",
		credentials: "include",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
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
