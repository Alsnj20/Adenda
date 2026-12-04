import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useMemo, useState } from "react"
import { amendmentQueryKey } from "../../hooks/useAmendment"
import { bellWatcherQueryKey, useBellWatcher } from "../../hooks/useBellWatcher"
import { dashboardQueryKey } from "../../hooks/useDashboard"
import { useNotification } from "../../hooks/useNotification"
import { useRole } from "../../hooks/useRole"
import { useWallet } from "../../hooks/useWallet"
import { buildBellPushTransferXdr, encodeMuxId } from "../../lib/adenda-bell"
import {
	type Amendment,
	claimPushDeposit,
	getAdendaConfig,
	type Project,
	type ProjectDashboard,
	signAmendment,
} from "../../lib/adenda-client"
import { parseAdendaError } from "../../lib/adenda-errors"
import { formatUsdc, parseUsdc } from "../../lib/adenda-format"
import { getNodeMeta } from "../../lib/adenda-meta"
import { findActorByPublicKey } from "../../lib/testnet-signer"
import {
	calcularSiguientePasoAdenda,
	enviarXdrFirmado,
	stroopsToInputAdenda,
} from "./modeloAdenda"

interface Params {
	projectId: bigint
	amendmentId: bigint
	project: Project
	dashboard: ProjectDashboard
	amendment: Amendment
	muxedAddress: string
	onMutated: () => void
}

export function usePanelAdenda({
	projectId,
	amendmentId,
	project,
	dashboard,
	amendment,
	muxedAddress,
	onMutated,
}: Params) {
	const { address, signTransaction, updateBalances, actors, selectActor } =
		useWallet()
	const { canClaim, platformAdmin } = useRole(project, dashboard.nodes)
	const { addNotification } = useNotification()
	const queryClient = useQueryClient()

	const {
		deposits,
		totalDetectedAmount,
		isFetching: isWatchingBell,
		refetch: refetchBell,
	} = useBellWatcher(projectId, amendmentId)

	const remainingFunding = useMemo(
		() =>
			amendment.required_funding > amendment.funded_so_far
				? amendment.required_funding - amendment.funded_so_far
				: 0n,
		[amendment.required_funding, amendment.funded_so_far],
	)

	const unallocatedVault = useMemo(() => {
		if (dashboard.unallocated_vault != null) return dashboard.unallocated_vault
		if (
			dashboard.vault_balance != null &&
			dashboard.vault_balance > dashboard.funded
		) {
			return dashboard.vault_balance - dashboard.funded
		}
		return 0n
	}, [dashboard.unallocated_vault, dashboard.vault_balance, dashboard.funded])

	const defaultClaimAmount = useMemo(() => {
		if (remainingFunding <= 0n) return 0n
		if (unallocatedVault > 0n) {
			return unallocatedVault < remainingFunding
				? unallocatedVault
				: remainingFunding
		}
		return remainingFunding
	}, [remainingFunding, unallocatedVault])

	const [pushAmountStr, setPushAmountStr] = useState(() =>
		stroopsToInputAdenda(remainingFunding),
	)
	const [claimAmountStr, setClaimAmountStr] = useState(() =>
		stroopsToInputAdenda(defaultClaimAmount),
	)
	const [isSigning, setIsSigning] = useState(false)
	const [isPushing, setIsPushing] = useState(false)
	const [isClaiming, setIsClaiming] = useState(false)
	const [copiedMux, setCopiedMux] = useState(false)
	const [justActivated, setJustActivated] = useState(false)
	const [lastPushTxHash, setLastPushTxHash] = useState<string | null>(null)
	const [actionError, setActionError] = useState<string | null>(null)

	useEffect(() => {
		setPushAmountStr(stroopsToInputAdenda(remainingFunding))
	}, [remainingFunding])

	useEffect(() => {
		setClaimAmountStr(stroopsToInputAdenda(defaultClaimAmount))
	}, [defaultClaimAmount])

	const muxId = useMemo(() => {
		try {
			return encodeMuxId(projectId, amendmentId)
		} catch {
			return 0n
		}
	}, [projectId, amendmentId])

	const signedSet = useMemo(
		() => new Set(amendment.signatures),
		[amendment.signatures],
	)
	const requiredSet = useMemo(
		() => new Set(amendment.required_signers),
		[amendment.required_signers],
	)

	const canSign = Boolean(
		address &&
			!amendment.executed &&
			requiredSet.has(address) &&
			!signedSet.has(address),
	)
	const alreadySigned = Boolean(address && signedSet.has(address))

	const firstPendingSignerAddr = useMemo(
		() =>
			amendment.required_signers.find((addr) => !signedSet.has(addr)) ?? null,
		[amendment.required_signers, signedSet],
	)
	const firstPendingActor = useMemo(
		() =>
			firstPendingSignerAddr
				? findActorByPublicKey(firstPendingSignerAddr)
				: null,
		[firstPendingSignerAddr],
	)
	const funderActor = useMemo(
		() => findActorByPublicKey(project.funder),
		[project.funder],
	)
	const bellOperatorActor = useMemo(() => {
		if (platformAdmin) {
			const exact = findActorByPublicKey(platformAdmin)
			if (exact) return exact
		}
		return actors.find((a) => a.id === "pm") ?? null
	}, [platformAdmin, actors])

	const handleSwitchActor = useCallback(
		(id: string, label: string) => {
			selectActor(id)
			setActionError(null)
			addNotification(`Ahora actúas como ${label}.`, "primary")
		},
		[selectActor, addNotification],
	)

	const unaffectedPayees = useMemo(() => {
		const seen = new Set<string>()
		const list: Array<{ payee: string; label: string }> = []
		for (const n of dashboard.nodes) {
			if (
				n.status === "Cancelled" ||
				requiredSet.has(n.payee) ||
				seen.has(n.payee)
			) {
				continue
			}
			seen.add(n.payee)
			const meta = getNodeMeta(projectId, n.id)
			list.push({
				payee: n.payee,
				label: meta?.title
					? `#${n.id.toString()} ${meta.title}`
					: `Entregable #${n.id.toString()}`,
			})
		}
		return list
	}, [dashboard.nodes, projectId, requiredSet])

	const describeSigner = useCallback(
		(signerAddr: string): string => {
			const knownActor = findActorByPublicKey(signerAddr)
			if (knownActor) return knownActor.label
			if (signerAddr === project.funder) return "Cliente"
			const matchingNodes = dashboard.nodes.filter(
				(n) => n.payee === signerAddr,
			)
			if (matchingNodes.length > 0) {
				const labels = matchingNodes.map((n) => {
					const meta = getNodeMeta(projectId, n.id)
					return meta?.title
						? `#${n.id.toString()} ${meta.title}`
						: `#${n.id.toString()}`
				})
				return `Proveedor (${labels.join(", ")})`
			}
			return "Proveedor afectado"
		},
		[dashboard.nodes, project.funder, projectId],
	)

	const invalidateAll = async () => {
		await Promise.all([
			queryClient.invalidateQueries({
				queryKey: amendmentQueryKey(projectId, amendmentId),
			}),
			queryClient.invalidateQueries({ queryKey: dashboardQueryKey(projectId) }),
			queryClient.invalidateQueries({
				queryKey: bellWatcherQueryKey(projectId, amendmentId),
			}),
		])
		onMutated()
	}

	const triggerActivationCelebration = (txHash?: string) => {
		setJustActivated(true)
		addNotification(
			`¡Nueva versión activada! Adenda #${amendmentId.toString()} ejecutada — proyecto en v${(project.version + 1n).toString()}.`,
			"success",
			txHash ? { txHash } : undefined,
		)
	}

	const handleCopyMux = async () => {
		if (!muxedAddress) return
		try {
			await navigator.clipboard.writeText(muxedAddress)
			setCopiedMux(true)
			addNotification("Dirección Bell (W…) copiada al portapapeles.", "primary")
			setTimeout(() => setCopiedMux(false), 2000)
		} catch {
			addNotification("No se pudo copiar la dirección.", "error")
		}
	}

	const handleSign = async () => {
		if (!address || !canSign) return
		setActionError(null)
		setIsSigning(true)
		try {
			const { executed, txHash } = await signAmendment(
				{ publicKey: address, signTransaction },
				projectId,
				amendmentId,
				address,
			)
			if (executed) {
				triggerActivationCelebration(txHash)
			} else {
				addNotification(
					"Firma registrada. Esperando las firmas o el depósito restante.",
					"success",
					{ txHash },
				)
			}
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			const parsed = parseAdendaError(err)
			setActionError(parsed.message)
			addNotification(parsed.message, "error")
		} finally {
			setIsSigning(false)
		}
	}

	const handlePushDeposit = async () => {
		if (!address) {
			addNotification(
				"Selecciona un usuario Testnet para enviar USDC.",
				"warning",
			)
			return
		}
		if (!muxedAddress) {
			setActionError("Dirección Bell W… no disponible.")
			return
		}
		setActionError(null)
		let amount: bigint
		try {
			amount = parseUsdc(pushAmountStr)
			if (amount <= 0n) throw new Error("El monto a enviar debe ser mayor a 0.")
		} catch (err) {
			setActionError(err instanceof Error ? err.message : String(err))
			return
		}
		setIsPushing(true)
		try {
			const cfg = getAdendaConfig()
			const xdrStr = await buildBellPushTransferXdr({
				rpcUrl: cfg.rpcUrl,
				networkPassphrase: cfg.networkPassphrase,
				usdcContractId: cfg.usdcContractId,
				fromAddress: address,
				muxedContractAddress: muxedAddress,
				amount,
				allowHttp: cfg.allowHttp,
			})
			const { signedTxXdr } = await signTransaction(xdrStr, {
				networkPassphrase: cfg.networkPassphrase,
				address,
			})
			const txHash = await enviarXdrFirmado(
				signedTxXdr,
				cfg.rpcUrl,
				cfg.networkPassphrase,
				cfg.allowHttp,
			)
			setLastPushTxHash(txHash)
			addNotification(
				`Depósito enviado (${formatUsdc(amount)} a W…). Ahora el Operador Bell puede confirmar el depósito.`,
				"success",
				{ txHash },
			)
			await refetchBell()
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			const parsed = parseAdendaError(err)
			setActionError(parsed.message)
			addNotification(parsed.message, "error")
		} finally {
			setIsPushing(false)
		}
	}

	const handleClaimPush = async () => {
		if (!address) {
			addNotification(
				"Cambia a PM / Operador Bell para confirmar el depósito.",
				"warning",
			)
			return
		}
		setActionError(null)
		let amount: bigint
		try {
			amount = parseUsdc(claimAmountStr)
			if (amount <= 0n) {
				throw new Error("El monto a confirmar debe ser mayor a 0.")
			}
		} catch (err) {
			setActionError(err instanceof Error ? err.message : String(err))
			return
		}
		setIsClaiming(true)
		try {
			const { executed, txHash } = await claimPushDeposit(
				{ publicKey: address, signTransaction },
				projectId,
				amendmentId,
				amount,
			)
			if (executed) {
				triggerActivationCelebration(txHash)
			} else {
				addNotification(
					`Depósito Bell confirmado (${formatUsdc(amount)}).`,
					"success",
					{
						txHash,
					},
				)
			}
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			const parsed = parseAdendaError(err)
			setActionError(parsed.message)
			addNotification(parsed.message, "error")
		} finally {
			setIsClaiming(false)
		}
	}

	const sigCount = amendment.signatures.length
	const reqSigCount = amendment.required_signers.length
	const sigPct =
		reqSigCount > 0
			? Math.min(100, Math.round((sigCount / reqSigCount) * 100))
			: 100
	const fundingPct =
		amendment.required_funding > 0n
			? Number(
					(amendment.funded_so_far * 100n) / amendment.required_funding > 100n
						? 100n
						: (amendment.funded_so_far * 100n) / amendment.required_funding,
				)
			: 100

	const nextStep = calcularSiguientePasoAdenda({
		amendment,
		project,
		address,
		sigCount,
		reqSigCount,
		canSign,
		isSigning,
		firstPendingSignerAddr,
		firstPendingActor,
		remainingFunding,
		unallocatedVault,
		canClaim,
		isClaiming,
		bellOperatorActor,
		funderActor,
		describeSigner,
		onSign: () => void handleSign(),
		onClaim: () => void handleClaimPush(),
		onSwitchActor: handleSwitchActor,
	})

	return {
		address,
		canClaim,
		deposits,
		totalDetectedAmount,
		isWatchingBell,
		remainingFunding,
		unallocatedVault,
		pushAmountStr,
		setPushAmountStr,
		claimAmountStr,
		setClaimAmountStr,
		isSigning,
		isPushing,
		isClaiming,
		copiedMux,
		justActivated,
		lastPushTxHash,
		actionError,
		muxId,
		signedSet,
		canSign,
		alreadySigned,
		firstPendingActor,
		funderActor,
		bellOperatorActor,
		unaffectedPayees,
		describeSigner,
		sigCount,
		reqSigCount,
		sigPct,
		fundingPct,
		nextStep,
		handleSwitchActor,
		handleCopyMux,
		handleSign,
		handlePushDeposit,
		handleClaimPush,
	}
}
