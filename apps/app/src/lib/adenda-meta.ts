export interface ProjectMeta {
	pid: number
	name: string
	client: string
	description?: string
	createdAt: string
}

export interface NodeMeta {
	pid: number
	nid: number
	title: string
	description?: string
	evidenceURIs?: string[]
}

export interface AmendmentMeta {
	pid: number
	aid: number
	title: string
	rationale: string
	createdAt: string
}

export interface AdendaMetaBundle {
	version: 1
	project: ProjectMeta | null
	nodes: NodeMeta[]
	amendments: AmendmentMeta[]
}

interface MetaStore {
	projects: Record<string, ProjectMeta>
	nodes: Record<string, NodeMeta>
	amendments: Record<string, AmendmentMeta>
}

export const ADENDA_META_STORAGE_KEY = "adenda:meta:v1"

const memoryFallback = new Map<string, string>()

function getStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
	if (typeof globalThis !== "undefined" && "localStorage" in globalThis && globalThis.localStorage) {
		return globalThis.localStorage
	}
	return {
		getItem: (k) => memoryFallback.get(k) ?? null,
		setItem: (k, v) => {
			memoryFallback.set(k, v)
		},
		removeItem: (k) => {
			memoryFallback.delete(k)
		},
	}
}

function emptyStore(): MetaStore {
	return { projects: {}, nodes: {}, amendments: {} }
}

function readStore(): MetaStore {
	try {
		const raw = getStorage().getItem(ADENDA_META_STORAGE_KEY)
		if (!raw) return emptyStore()
		const parsed = JSON.parse(raw) as Partial<MetaStore>
		return {
			projects: parsed.projects ?? {},
			nodes: parsed.nodes ?? {},
			amendments: parsed.amendments ?? {},
		}
	} catch {
		return emptyStore()
	}
}

function writeStore(store: MetaStore): void {
	getStorage().setItem(ADENDA_META_STORAGE_KEY, JSON.stringify(store))
}

function pKey(pid: number | bigint): string {
	return String(Number(pid))
}

function nKey(pid: number | bigint, nid: number | bigint): string {
	return `${Number(pid)}:${Number(nid)}`
}

function aKey(pid: number | bigint, aid: number | bigint): string {
	return `${Number(pid)}:${Number(aid)}`
}

export function getProjectMeta(pid: number | bigint): ProjectMeta | null {
	return readStore().projects[pKey(pid)] ?? null
}

export function setProjectMeta(meta: ProjectMeta): void {
	const store = readStore()
	store.projects[pKey(meta.pid)] = { ...meta }
	writeStore(store)
}

export function getNodeMeta(
	pid: number | bigint,
	nid: number | bigint,
): NodeMeta | null {
	return readStore().nodes[nKey(pid, nid)] ?? null
}

export function setNodeMeta(meta: NodeMeta): void {
	const store = readStore()
	store.nodes[nKey(meta.pid, meta.nid)] = { ...meta }
	writeStore(store)
}

export function getAmendmentMeta(
	pid: number | bigint,
	aid: number | bigint,
): AmendmentMeta | null {
	return readStore().amendments[aKey(pid, aid)] ?? null
}

export function setAmendmentMeta(meta: AmendmentMeta): void {
	const store = readStore()
	store.amendments[aKey(meta.pid, meta.aid)] = { ...meta }
	writeStore(store)
}

export function exportProjectBundle(pid: number | bigint): string {
	const numericPid = Number(pid)
	const store = readStore()
	const project = store.projects[pKey(numericPid)] ?? null
	const nodes = Object.values(store.nodes)
		.filter((n) => n.pid === numericPid)
		.sort((a, b) => a.nid - b.nid)
	const amendments = Object.values(store.amendments)
		.filter((a) => a.pid === numericPid)
		.sort((a, b) => a.aid - b.aid)

	const bundle: AdendaMetaBundle = {
		version: 1,
		project,
		nodes,
		amendments,
	}
	return JSON.stringify(bundle, null, 2)
}

export function importProjectBundle(json: string): AdendaMetaBundle {
	let parsed: unknown
	try {
		parsed = JSON.parse(json)
	} catch {
		throw new Error("Invalid Adenda metadata bundle: malformed JSON")
	}

	if (!parsed || typeof parsed !== "object") {
		throw new Error("Invalid Adenda metadata bundle: expected object")
	}

	const candidate = parsed as Partial<AdendaMetaBundle>
	if (candidate.version !== 1) {
		throw new Error("Invalid Adenda metadata bundle: unsupported version")
	}
	if (!Array.isArray(candidate.nodes) || !Array.isArray(candidate.amendments)) {
		throw new Error("Invalid Adenda metadata bundle: missing nodes or amendments")
	}

	const bundle: AdendaMetaBundle = {
		version: 1,
		project: candidate.project ?? null,
		nodes: candidate.nodes,
		amendments: candidate.amendments,
	}

	const store = readStore()
	if (bundle.project) {
		store.projects[pKey(bundle.project.pid)] = { ...bundle.project }
	}
	for (const node of bundle.nodes) {
		store.nodes[nKey(node.pid, node.nid)] = { ...node }
	}
	for (const amendment of bundle.amendments) {
		store.amendments[aKey(amendment.pid, amendment.aid)] = { ...amendment }
	}
	writeStore(store)

	return bundle
}

export function clearAdendaMeta(): void {
	getStorage().removeItem(ADENDA_META_STORAGE_KEY)
}

/**
 * Canonical AndesTech "Portal Minero" demo preset:
 * - 4 deliverables: Datos ($4,000), Diseño UI ($3,000), Auditoría ($3,000), Redacción ($1,500)
 * - Default v2 amendment rationale ("Módulo reportes PDF")
 */
export const ANDESTECH_PRESET: {
	project: Omit<ProjectMeta, "pid">
	nodes: Array<Omit<NodeMeta, "pid"> & { defaultAmountUsdc: number }>
	defaultAmendmentV2: Omit<AmendmentMeta, "pid" | "aid">
} = {
	project: {
		name: "AndesTech — Portal Minero",
		client: "Minera del Sur S.A.",
		description:
			"Plataforma de monitoreo operativo y reportería en tiempo real para faenas mineras.",
		createdAt: "2026-11-29T00:00:00.000Z",
	},
	nodes: [
		{
			nid: 1,
			title: "Datos",
			description: "Ingesta ETL, modelo de telemetría y API de consultas ($4,000).",
			defaultAmountUsdc: 4000,
			evidenceURIs: [],
		},
		{
			nid: 2,
			title: "Diseño UI",
			description: "Sistema de diseño y pantallas operativas del portal ($3,000).",
			defaultAmountUsdc: 3000,
			evidenceURIs: [],
		},
		{
			nid: 3,
			title: "Auditoría",
			description: "Auditoría de seguridad, pruebas de carga y QA integral ($3,000).",
			defaultAmountUsdc: 3000,
			evidenceURIs: [],
		},
		{
			nid: 4,
			title: "Redacción",
			description: "Manual operativo y documentación técnica independiente ($1,500).",
			defaultAmountUsdc: 1500,
			evidenceURIs: [],
		},
	],
	defaultAmendmentV2: {
		title: "Adenda #1 · v1→v2 — Módulo reportes PDF",
		rationale:
			"El cliente solicita agregar exportación de reportes PDF regulatorios con impacto en Datos (+$1,000), Diseño UI (+$600) y Auditoría (+$400).",
		createdAt: "2026-11-29T00:00:00.000Z",
	},
}

export function applyAndesTechPreset(pid: number | bigint): AdendaMetaBundle {
	const numericPid = Number(pid)
	setProjectMeta({ pid: numericPid, ...ANDESTECH_PRESET.project })
	for (const node of ANDESTECH_PRESET.nodes) {
		setNodeMeta({
			pid: numericPid,
			nid: node.nid,
			title: node.title,
			description: node.description,
			evidenceURIs: [...(node.evidenceURIs ?? [])],
		})
	}
	setAmendmentMeta({
		pid: numericPid,
		aid: 1,
		...ANDESTECH_PRESET.defaultAmendmentV2,
	})
	return JSON.parse(exportProjectBundle(numericPid)) as AdendaMetaBundle
}
