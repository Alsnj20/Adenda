/**
 * Local metadata cache for rooms (project name/client/description, node
 * titles/evidence, amendment rationale, …).
 *
 * THE RULE — server wins, local is a TTL cache:
 * - Server wins on read: every successful rooms fetch overwrites the local
 *   entries it returns (write-through in `rooms-client`, mirrored by the
 *   `useProjectMeta` sync). The freshest server payload always replaces
 *   local state.
 * - Local is an offline TTL cache: getters serve entries instantly at any
 *   age, but entries older than META_CACHE_TTL_MS are stale — readers must
 *   do a blocking server refetch instead of trusting them. When the fetch
 *   fails (offline), the stale local copy is still returned so the UI keeps
 *   working. This offline-fallback-over-freshness tradeoff is deliberate:
 *   rooms metadata is human-curated and slow-moving, so a stale title beats
 *   a blank screen.
 * - Bump META_CACHE_VERSION to invalidate every legacy entry at once: the
 *   storage key embeds the version, and the stored envelope carries it too,
 *   so payloads written by older code read back as empty.
 */

export interface ProjectMeta {
	pid: number
	name: string
	client: string
	description?: string
	metaHash?: string
	createdAt: string
	/** Local receipt timestamp (ISO). Stamped on write; drives the TTL. */
	updatedAt?: string
}

export interface NodeMeta {
	pid: number
	nid: number
	title: string
	description?: string
	evidenceURIs?: string[]
	metaHash?: string
	/** Local receipt timestamp (ISO). Stamped on write; drives the TTL. */
	updatedAt?: string
}

export interface AmendmentMeta {
	pid: number
	aid: number
	title: string
	rationale: string
	metaHash?: string
	createdAt: string
	/** Local receipt timestamp (ISO). Stamped on write; drives the TTL. */
	updatedAt?: string
}

export interface AdendaMetaBundle {
	version: 1
	project: ProjectMeta | null
	nodes: NodeMeta[]
	amendments: AmendmentMeta[]
}

interface MetaStore {
	version: number
	projects: Record<string, ProjectMeta>
	nodes: Record<string, NodeMeta>
	amendments: Record<string, AmendmentMeta>
}

export const META_CACHE_VERSION = 2

export const ADENDA_META_STORAGE_KEY = `adenda:meta:v${META_CACHE_VERSION}`

/**
 * Freshness window for cached entries (5 minutes). Metadata is
 * human-curated and changes rarely, so serving minutes-old data is
 * harmless; the window is short enough that an edit from another device
 * surfaces promptly after refetch, yet long enough to avoid a rooms
 * round-trip on every navigation while online. Aligned with the
 * react-query `staleTime` in `useProjectMeta`.
 */
export const META_CACHE_TTL_MS = 5 * 60 * 1000

const memoryFallback = new Map<string, string>()

function getStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
	if (
		typeof globalThis !== "undefined" &&
		"localStorage" in globalThis &&
		globalThis.localStorage
	) {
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
	return {
		version: META_CACHE_VERSION,
		projects: {},
		nodes: {},
		amendments: {},
	}
}

/**
 * Coerces an unknown payload to the current store shape, or returns null
 * when it is legacy (missing/old `version`) or malformed. Bumping
 * META_CACHE_VERSION therefore invalidates every previously cached entry.
 */
export function asCurrentMetaStore(parsed: unknown): MetaStore | null {
	if (!parsed || typeof parsed !== "object") return null
	const candidate = parsed as Partial<MetaStore>
	if (candidate.version !== META_CACHE_VERSION) return null
	return {
		version: META_CACHE_VERSION,
		projects: { ...(candidate.projects ?? {}) },
		nodes: { ...(candidate.nodes ?? {}) },
		amendments: { ...(candidate.amendments ?? {}) },
	}
}

function readStore(): MetaStore {
	try {
		const raw = getStorage().getItem(ADENDA_META_STORAGE_KEY)
		if (!raw) return emptyStore()
		return asCurrentMetaStore(JSON.parse(raw)) ?? emptyStore()
	} catch {
		return emptyStore()
	}
}

function writeStore(store: MetaStore): void {
	getStorage().setItem(ADENDA_META_STORAGE_KEY, JSON.stringify(store))
}

function stampedNow(): string {
	return new Date().toISOString()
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
	store.projects[pKey(meta.pid)] = { ...meta, updatedAt: stampedNow() }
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
	store.nodes[nKey(meta.pid, meta.nid)] = {
		...meta,
		updatedAt: stampedNow(),
	}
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
	store.amendments[aKey(meta.pid, meta.aid)] = {
		...meta,
		updatedAt: stampedNow(),
	}
	writeStore(store)
}

export function listProjectMetas(): ProjectMeta[] {
	return Object.values(readStore().projects).sort((a, b) => a.pid - b.pid)
}

/**
 * True when a receipt timestamp is missing, unparseable, or older than
 * META_CACHE_TTL_MS. Missing timestamps (legacy entries) are stale so the
 * first read after an upgrade forces a server refetch.
 */
export function isMetaStale(
	updatedAt: string | undefined,
	now: number = Date.now(),
): boolean {
	if (!updatedAt) return true
	const stamp = Date.parse(updatedAt)
	if (!Number.isFinite(stamp)) return true
	return now - stamp > META_CACHE_TTL_MS
}

export function isProjectMetaStale(pid: number | bigint): boolean {
	const meta = getProjectMeta(pid)
	return !meta || isMetaStale(meta.updatedAt)
}

export function isNodeMetaStale(
	pid: number | bigint,
	nid: number | bigint,
): boolean {
	const meta = getNodeMeta(pid, nid)
	return !meta || isMetaStale(meta.updatedAt)
}

export function isAmendmentMetaStale(
	pid: number | bigint,
	aid: number | bigint,
): boolean {
	const meta = getAmendmentMeta(pid, aid)
	return !meta || isMetaStale(meta.updatedAt)
}

/**
 * Assembles the locally cached bundle for a project, or null when nothing
 * is cached. Returns entries at any age — callers decide staleness via
 * `isLocalBundleStale`, so offline reads can still fall back to stale data.
 */
export function readLocalBundle(pid: number | bigint): AdendaMetaBundle | null {
	const numericPid = Number(pid)
	const store = readStore()
	const project = store.projects[pKey(numericPid)] ?? null
	const nodes = Object.values(store.nodes)
		.filter((n) => n.pid === numericPid)
		.sort((a, b) => a.nid - b.nid)
	const amendments = Object.values(store.amendments)
		.filter((a) => a.pid === numericPid)
		.sort((a, b) => a.aid - b.aid)
	if (!project && nodes.length === 0 && amendments.length === 0) return null
	return { version: 1, project, nodes, amendments }
}

/**
 * True when there is no cached project, or any cached entry (project, node,
 * amendment) is missing a receipt timestamp or older than META_CACHE_TTL_MS.
 * Readers use this to decide between serving the cache and doing a blocking
 * server refetch.
 */
export function isLocalBundleStale(pid: number | bigint): boolean {
	const bundle = readLocalBundle(pid)
	if (!bundle?.project) return true
	const entries: Array<{ updatedAt?: string }> = [
		bundle.project,
		...bundle.nodes,
		...bundle.amendments,
	]
	return entries.some((entry) => isMetaStale(entry.updatedAt))
}

/**
 * Oldest receipt timestamp in the cached bundle (ms epoch), or undefined
 * when the bundle is missing or any entry lacks a valid timestamp. Used as
 * `initialDataUpdatedAt` so warm cache entries age out per THE RULE.
 */
export function localBundleUpdatedAtMs(
	pid: number | bigint,
): number | undefined {
	const bundle = readLocalBundle(pid)
	if (!bundle?.project) return undefined
	const stamps: number[] = []
	for (const entry of [bundle.project, ...bundle.nodes, ...bundle.amendments]) {
		if (!entry.updatedAt) return undefined
		const stamp = Date.parse(entry.updatedAt)
		if (!Number.isFinite(stamp)) return undefined
		stamps.push(stamp)
	}
	if (stamps.length === 0) return undefined
	return Math.min(...stamps)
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
		throw new Error(
			"Invalid Adenda metadata bundle: missing nodes or amendments",
		)
	}

	const bundle: AdendaMetaBundle = {
		version: 1,
		project: candidate.project ?? null,
		nodes: candidate.nodes,
		amendments: candidate.amendments,
	}

	const store = readStore()
	if (bundle.project) {
		store.projects[pKey(bundle.project.pid)] = {
			...bundle.project,
			updatedAt: stampedNow(),
		}
	}
	for (const node of bundle.nodes) {
		store.nodes[nKey(node.pid, node.nid)] = {
			...node,
			updatedAt: stampedNow(),
		}
	}
	for (const amendment of bundle.amendments) {
		store.amendments[aKey(amendment.pid, amendment.aid)] = {
			...amendment,
			updatedAt: stampedNow(),
		}
	}
	writeStore(store)

	return bundle
}

export function clearAdendaMeta(): void {
	getStorage().removeItem(ADENDA_META_STORAGE_KEY)
}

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
			description:
				"Ingesta ETL, modelo de telemetría y API de consultas ($4,000).",
			defaultAmountUsdc: 4000,
			evidenceURIs: [],
		},
		{
			nid: 2,
			title: "Diseño UI",
			description:
				"Sistema de diseño y pantallas operativas del portal ($3,000).",
			defaultAmountUsdc: 3000,
			evidenceURIs: [],
		},
		{
			nid: 3,
			title: "Auditoría",
			description:
				"Auditoría de seguridad, pruebas de carga y QA integral ($3,000).",
			defaultAmountUsdc: 3000,
			evidenceURIs: [],
		},
		{
			nid: 4,
			title: "Redacción",
			description:
				"Manual operativo y documentación técnica independiente ($1,500).",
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
