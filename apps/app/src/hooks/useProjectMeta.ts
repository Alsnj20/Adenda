import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import {
	type AdendaMetaBundle,
	type AmendmentMeta,
	getAmendmentMeta,
	getNodeMeta,
	getProjectMeta,
	isLocalBundleStale,
	listProjectMetas,
	localBundleUpdatedAtMs,
	META_CACHE_TTL_MS,
	type NodeMeta,
	type ProjectMeta,
	readLocalBundle,
	setProjectMeta,
} from "../lib/adenda-meta"
import {
	type ApiProjectBundle,
	type DisputeLog,
	fetchRoomBundle,
	fetchRoomsProjectsMeta,
} from "../lib/rooms-client"

export function projectMetaQueryKey(pid: bigint | number) {
	return ["adenda", "meta", "project", Number(pid)] as const
}

export function allProjectsMetaQueryKey() {
	return ["adenda", "meta", "all-projects"] as const
}

/**
 * Wraps a locally cached bundle as an API bundle. Dispute logs are never
 * cached locally, so the offline fallback carries an empty list. The cache
 * rule itself lives in `adenda-meta.ts`: server wins on read, local is a
 * TTL cache with offline fallback.
 */
function toApiBundle(local: AdendaMetaBundle): ApiProjectBundle {
	return { ...local, disputes: [] }
}

/**
 * Loads off-chain metadata & dispute logs for a project from its room
 * (`GET /api/rooms/:id/bundle`), enforcing the metas cache rule:
 * - fresh local cache → served instantly, no network round-trip;
 * - stale/missing cache → blocking server refetch (server wins on read and
 *   overwrites local via write-through in `fetchRoomBundle`);
 * - fetch failure (offline) → stale local copy is returned instead of
 *   blanking the UI.
 */
export function useProjectMeta(pid?: bigint | number) {
	const numericPid = pid != null ? Number(pid) : undefined

	const warmInitial = useMemo(() => {
		if (numericPid == null || isLocalBundleStale(numericPid)) return undefined
		const local = readLocalBundle(numericPid)
		return local ? toApiBundle(local) : undefined
	}, [numericPid])

	const query = useQuery<ApiProjectBundle | null>({
		queryKey:
			numericPid != null
				? projectMetaQueryKey(numericPid)
				: ["adenda", "meta", "project", "none"],
		enabled:
			numericPid != null && Number.isFinite(numericPid) && numericPid > 0,
		staleTime: META_CACHE_TTL_MS,
		retry: false,
		initialData: warmInitial,
		initialDataUpdatedAt:
			warmInitial != null && numericPid != null
				? (localBundleUpdatedAtMs(numericPid) ?? Date.now())
				: undefined,
		queryFn: async () => {
			if (numericPid == null) return null
			if (!isLocalBundleStale(numericPid)) {
				const warm = readLocalBundle(numericPid)
				if (warm) return toApiBundle(warm)
			}
			const bundle = await fetchRoomBundle(numericPid)
			if (bundle) return bundle
			const fallback = readLocalBundle(numericPid)
			return fallback ? toApiBundle(fallback) : null
		},
	})

	const bundle = query.data ?? null

	const projectMeta: ProjectMeta | null = useMemo(() => {
		if (bundle?.project) return bundle.project
		return numericPid != null ? getProjectMeta(numericPid) : null
	}, [bundle, numericPid])

	const nodesById = useMemo(() => {
		const map = new Map<number, NodeMeta>()
		for (const n of bundle?.nodes ?? []) {
			map.set(n.nid, n)
		}
		return map
	}, [bundle])

	const amendmentsById = useMemo(() => {
		const map = new Map<number, AmendmentMeta>()
		for (const a of bundle?.amendments ?? []) {
			map.set(a.aid, a)
		}
		return map
	}, [bundle])

	const disputes: DisputeLog[] = useMemo(() => bundle?.disputes ?? [], [bundle])

	const getNode = (nid: bigint | number): NodeMeta | null => {
		const num = Number(nid)
		const fromApi = nodesById.get(num)
		if (fromApi) return fromApi
		return numericPid != null ? getNodeMeta(numericPid, num) : null
	}

	const getAmendment = (aid: bigint | number): AmendmentMeta | null => {
		const num = Number(aid)
		const fromApi = amendmentsById.get(num)
		if (fromApi) return fromApi
		return numericPid != null ? getAmendmentMeta(numericPid, num) : null
	}

	return {
		bundle,
		projectMeta,
		disputes,
		getNode,
		getAmendment,
		isLoading: query.isLoading,
		refetch: query.refetch,
	}
}

/**
 * Loads project metadata for every room-backed project (`GET /api/projects`
 * room list). Warms first paint from the local cache, then does a blocking
 * server refetch (server wins on read); when offline it falls back to the
 * local TTL cache instead of returning an empty list.
 */
export function useAllProjectsMeta() {
	const warmAll = useMemo(() => listProjectMetas(), [])
	const query = useQuery<ProjectMeta[]>({
		queryKey: allProjectsMetaQueryKey(),
		staleTime: META_CACHE_TTL_MS,
		retry: false,
		initialData: warmAll.length > 0 ? warmAll : undefined,
		queryFn: async () => {
			const list = await fetchRoomsProjectsMeta()
			if (list.length > 0) {
				for (const item of list) {
					setProjectMeta(item)
				}
				return list
			}
			const local = listProjectMetas()
			return local.length > 0 ? local : list
		},
	})

	const byPid = useMemo(() => {
		const map = new Map<number, ProjectMeta>()
		for (const p of query.data ?? []) {
			map.set(p.pid, p)
		}
		return map
	}, [query.data])

	const getMeta = (pid: bigint | number): ProjectMeta | null => {
		const num = Number(pid)
		return byPid.get(num) ?? getProjectMeta(num)
	}

	return {
		projectsMeta: query.data ?? [],
		byPid,
		getMeta,
		isLoading: query.isLoading,
		refetch: query.refetch,
	}
}
