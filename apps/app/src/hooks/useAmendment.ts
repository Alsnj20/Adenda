import { deriveMuxedContractAddress } from "@adenda/contracts/mux"
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import {
	type Amendment,
	getAdendaConfig,
	getAmendment,
	getDashboard,
	getProject,
	type Project,
	type ProjectDashboard,
} from "../lib/adenda-client"

export interface AmendmentBundle {
	amendment: Amendment
	project: Project
	dashboard: ProjectDashboard
}

export function amendmentQueryKey(
	pid: bigint | number | undefined,
	aid: bigint | number | undefined,
) {
	return [
		"adenda",
		"amendment",
		pid != null ? String(pid) : "none",
		aid != null ? String(aid) : "none",
	] as const
}

/**
 * Fetches `getAmendment(pid, aid)`, `getProject(pid)`, `getDashboard(pid)`,
 * and derives the CAP-84 Bell muxed contract address (`W…`) for `(pid, aid)`.
 */
export function useAmendment(
	pid: bigint | number | undefined,
	aid: bigint | number | undefined,
) {
	const enabled =
		pid != null && aid != null && BigInt(pid) > 0n && BigInt(aid) > 0n

	const query = useQuery<AmendmentBundle>({
		queryKey: amendmentQueryKey(pid, aid),
		enabled,
		refetchInterval: 8_000,
		queryFn: async () => {
			if (pid == null || aid == null) throw new Error("Missing amendment id")
			const projectId = BigInt(pid)
			const amendmentId = BigInt(aid)
			const [amendment, project, dashboard] = await Promise.all([
				getAmendment(projectId, amendmentId),
				getProject(projectId),
				getDashboard(projectId),
			])
			return { amendment, project, dashboard }
		},
	})

	const muxedAddress = useMemo(() => {
		if (pid == null || aid == null) return null
		const { adendaContractId } = getAdendaConfig()
		if (!adendaContractId) return null
		try {
			return deriveMuxedContractAddress(
				adendaContractId,
				BigInt(pid),
				BigInt(aid),
			)
		} catch {
			return null
		}
	}, [pid, aid])

	return {
		...query,
		amendment: query.data?.amendment,
		project: query.data?.project,
		dashboard: query.data?.dashboard,
		muxedAddress,
	}
}
