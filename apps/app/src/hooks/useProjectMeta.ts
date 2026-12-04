import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import {
	type AmendmentMeta,
	getAmendmentMeta,
	getNodeMeta,
	getProjectMeta,
	type NodeMeta,
	type ProjectMeta,
	setAmendmentMeta,
	setNodeMeta,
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

function syncBundleToLocalCache(bundle: ApiProjectBundle): void {
	if (bundle.project) {
		setProjectMeta(bundle.project)
	}
	for (const node of bundle.nodes) {
		setNodeMeta(node)
	}
	for (const amendment of bundle.amendments) {
		setAmendmentMeta(amendment)
	}
}

/**
 * Loads off-chain metadata & dispute logs for a project from its room
 * (`GET /api/rooms/:id/bundle`), syncing into `adenda-meta.ts` local cache
 * and falling back seamlessly if the API is offline. Role filtering is
 * enforced server-side by the rooms endpoint.
 */
export function useProjectMeta(pid?: bigint | number) {
	const numericPid = pid != null ? Number(pid) : undefined

	const query = useQuery<ApiProjectBundle | null>({
		queryKey:
			numericPid != null
				? projectMetaQueryKey(numericPid)
				: ["adenda", "meta", "project", "none"],
		enabled:
			numericPid != null && Number.isFinite(numericPid) && numericPid > 0,
		staleTime: 10_000,
		retry: false,
		queryFn: async () => {
			if (numericPid == null) return null
			const bundle = await fetchRoomBundle(numericPid)
			if (bundle) {
				syncBundleToLocalCache(bundle)
			}
			return bundle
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
 * room list), syncing into `adenda-meta.ts` local cache and falling back to
 * local cache if offline.
 */
export function useAllProjectsMeta() {
	const query = useQuery<ProjectMeta[]>({
		queryKey: allProjectsMetaQueryKey(),
		staleTime: 15_000,
		retry: false,
		queryFn: async () => {
			const list = await fetchRoomsProjectsMeta()
			for (const item of list) {
				setProjectMeta(item)
			}
			return list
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
