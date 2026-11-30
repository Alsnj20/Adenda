import { useMemo } from "react"
import type { NodeView, Project } from "../lib/adenda-client"
import { useWallet } from "./useWallet"

export type RoleLabel =
	| "Admin"
	| "Funder"
	| "Admin / Funder"
	| "Proveedor"
	| "Externo"
	| "Sin wallet"

export interface ProjectRole {
	isAdmin: boolean
	isFunder: boolean
	payeeNodeIds: bigint[]
	roleLabel: RoleLabel
}

/**
 * Derive the connected wallet's role(s) within a project from `project` and `nodes`.
 */
export function useRole(
	project?: Project | null,
	nodes?: readonly NodeView[] | null,
	addressOverride?: string,
): ProjectRole {
	const { address: walletAddress } = useWallet()
	const address = addressOverride ?? walletAddress

	return useMemo(() => {
		if (!address) {
			return {
				isAdmin: false,
				isFunder: false,
				payeeNodeIds: [],
				roleLabel: "Sin wallet",
			}
		}

		const isAdmin = Boolean(project && project.admin === address)
		const isFunder = Boolean(project && project.funder === address)
		const payeeNodeIds = (nodes ?? [])
			.filter((n) => n.payee === address)
			.map((n) => n.id)

		let roleLabel: RoleLabel = "Externo"
		if (isAdmin && isFunder) {
			roleLabel = "Admin / Funder"
		} else if (isAdmin) {
			roleLabel = "Admin"
		} else if (isFunder) {
			roleLabel = "Funder"
		} else if (payeeNodeIds.length > 0) {
			roleLabel = "Proveedor"
		}

		return {
			isAdmin,
			isFunder,
			payeeNodeIds,
			roleLabel,
		}
	}, [address, project, nodes])
}
