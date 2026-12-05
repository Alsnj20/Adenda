import { useQuery } from "@tanstack/react-query"
import {
	type Amendment,
	getAmendment,
	getDashboard,
	getProject,
	type Project,
	type ProjectDashboard,
} from "../lib/adenda-client"

export interface DashboardBundle {
	dashboard: ProjectDashboard
	project: Project
	amendments: Amendment[]
}

export function dashboardQueryKey(pid: bigint | number | undefined) {
	return ["adenda", "dashboard", pid != null ? String(pid) : "none"] as const
}

/**
 * Fetches `getDashboard(pid)`, `getProject(pid)`, and all amendments `1..project.amendment_count`.
 * Polls every 8 seconds.
 */
export function useDashboard(pid: bigint | number | undefined) {
	const enabled = pid != null && BigInt(pid) > 0n

	const query = useQuery<DashboardBundle>({
		queryKey: dashboardQueryKey(pid),
		enabled,
		refetchInterval: 8_000,
		queryFn: async () => {
			if (pid == null) throw new Error("Missing project id")
			const projectId = BigInt(pid)
			const [dashboard, project] = await Promise.all([
				getDashboard(projectId),
				getProject(projectId),
			])

			const count = Number(project.amendment_count)
			const amendments =
				count > 0
					? await Promise.all(
							Array.from({ length: count }, (_, idx) =>
								getAmendment(projectId, BigInt(idx + 1)),
							),
						)
					: []

			return { dashboard, project, amendments }
		},
	})

	return {
		...query,
		dashboard: query.data?.dashboard,
		project: query.data?.project,
		amendments: query.data?.amendments ?? [],
	}
}
