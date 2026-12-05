import type { BellPushDeposit } from "@adenda/contracts/mux"
import { deriveMuxedContractAddress } from "@adenda/contracts/mux"
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { fetchBellPushDeposits } from "../lib/adenda-bell"
import { getAdendaConfig } from "../lib/adenda-client"

export function bellWatcherQueryKey(
	pid: bigint | number | undefined,
	aid: bigint | number | undefined,
) {
	return [
		"adenda",
		"bell-deposits",
		pid != null ? String(pid) : "none",
		aid != null ? String(aid) : "none",
	] as const
}

/**
 * Polls Stellar RPC every 6 seconds for CAP-84 Bell push USDC deposits
 * matching `(pid, aid)` — works for genesis (`aid = 0`) and amendments (`aid >= 1`).
 */
export function useBellWatcher(
	pid: bigint | number | undefined,
	aid: bigint | number | undefined,
	opts?: { enabled?: boolean; startLedger?: number },
) {
	const cfg = getAdendaConfig()
	const enabled =
		(opts?.enabled ?? true) &&
		pid != null &&
		aid != null &&
		BigInt(pid) > 0n &&
		BigInt(aid) >= 0n &&
		Boolean(cfg.adendaContractId) &&
		Boolean(cfg.usdcContractId)

	const muxedAddress = useMemo(() => {
		if (pid == null || aid == null || !cfg.adendaContractId) return null
		try {
			return deriveMuxedContractAddress(
				cfg.adendaContractId,
				BigInt(pid),
				BigInt(aid),
			)
		} catch {
			return null
		}
	}, [cfg.adendaContractId, pid, aid])

	const query = useQuery<BellPushDeposit[]>({
		queryKey: bellWatcherQueryKey(pid, aid),
		enabled,
		refetchInterval: 6_000,
		queryFn: async () => {
			if (pid == null || aid == null) throw new Error("Missing bell id")
			return fetchBellPushDeposits({
				rpcUrl: cfg.rpcUrl,
				usdcContractId: cfg.usdcContractId,
				adendaContractId: cfg.adendaContractId,
				pid: BigInt(pid),
				aid: BigInt(aid),
				startLedger: opts?.startLedger,
				allowHttp: cfg.allowHttp,
			})
		},
	})

	const deposits = query.data ?? []
	const totalDetectedAmount = useMemo(
		() => deposits.reduce((sum, d) => sum + d.amount, 0n),
		[deposits],
	)

	return {
		...query,
		deposits,
		totalDetectedAmount,
		muxedAddress,
	}
}
