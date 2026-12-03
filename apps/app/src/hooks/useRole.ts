import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import {
	type ContractConfig,
	type NodeView,
	type Project,
	getAdendaConfig,
	getConfig,
} from "../lib/adenda-client"
import { useWallet } from "./useWallet"

export type RoleLabel =
	| "Platform Admin"
	| "Admin"
	| "Funder"
	| "Admin / Funder"
	| "Árbitro"
	| "Proveedor"
	| "Externo"
	| "Sin wallet"

export interface ProjectRole {
	isPlatformAdmin: boolean
	platformAdmin: string | null
	isAdmin: boolean
	isFunder: boolean
	isArbiter: boolean
	payeeNodeIds: bigint[]
	canClaim: boolean
	canApprove: boolean
	canRelease: boolean
	canCancelAsArbiter: boolean
	canCancel2of2: boolean
	roleLabel: RoleLabel
}

export function contractConfigQueryKey() {
	const cfg = getAdendaConfig()
	return ["adenda", "config", cfg.adendaContractId] as const
}

/**
 * Derive the connected wallet's role(s) and permissions within a project
 * from contract `get_config()`, `project`, and `nodes`.
 */
export function useRole(
	project?: Project | null,
	nodes?: readonly NodeView[] | null,
	addressOverride?: string,
): ProjectRole {
	const { address: walletAddress } = useWallet()
	const address = addressOverride ?? walletAddress
	const cfg = getAdendaConfig()

	const { data: contractConfig } = useQuery<ContractConfig>({
		queryKey: contractConfigQueryKey(),
		enabled: Boolean(cfg.adendaContractId),
		staleTime: 5 * 60_000,
		queryFn: () => getConfig(),
	})

	return useMemo(() => {
		const platformAdmin = contractConfig?.platform_admin || null

		if (!address) {
			return {
				isPlatformAdmin: false,
				platformAdmin,
				isAdmin: false,
				isFunder: false,
				isArbiter: false,
				payeeNodeIds: [],
				canClaim: false,
				canApprove: false,
				canRelease: false,
				canCancelAsArbiter: false,
				canCancel2of2: false,
				roleLabel: "Sin wallet",
			}
		}

		const isPlatformAdmin = Boolean(
			platformAdmin && platformAdmin === address,
		)
		const isAdmin = Boolean(project && project.admin === address)
		const isFunder = Boolean(project && project.funder === address)
		const isArbiter = Boolean(project?.arbiter && project.arbiter === address)
		const payeeNodeIds = (nodes ?? [])
			.filter((n) => n.payee === address)
			.map((n) => n.id)

		const canClaim = isPlatformAdmin
		const canApprove = isFunder || isArbiter
		const canRelease = Boolean(address)
		const canCancelAsArbiter = isArbiter
		const canCancel2of2 = isAdmin || isFunder

		let roleLabel: RoleLabel = "Externo"
		if (isAdmin && isFunder) {
			roleLabel = "Admin / Funder"
		} else if (isArbiter) {
			roleLabel = "Árbitro"
		} else if (isAdmin) {
			roleLabel = "Admin"
		} else if (isFunder) {
			roleLabel = "Funder"
		} else if (payeeNodeIds.length > 0) {
			roleLabel = "Proveedor"
		} else if (isPlatformAdmin) {
			roleLabel = "Platform Admin"
		}

		return {
			isPlatformAdmin,
			platformAdmin,
			isAdmin,
			isFunder,
			isArbiter,
			payeeNodeIds,
			canClaim,
			canApprove,
			canRelease,
			canCancelAsArbiter,
			canCancel2of2,
			roleLabel,
		}
	}, [address, contractConfig, project, nodes])
}
