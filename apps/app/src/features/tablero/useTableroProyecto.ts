import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
	type ChangeEvent,
	type FormEvent,
	useMemo,
	useRef,
	useState,
} from "react"
import { bellWatcherQueryKey, useBellWatcher } from "../../hooks/useBellWatcher"
import { dashboardQueryKey, useDashboard } from "../../hooks/useDashboard"
import { useNotification } from "../../hooks/useNotification"
import { projectMetaQueryKey, useProjectMeta } from "../../hooks/useProjectMeta"
import { contractConfigQueryKey, useRole } from "../../hooks/useRole"
import { useWallet } from "../../hooks/useWallet"
import {
	downloadProjectReportPdf,
	saveAmendmentMetaApi,
	saveNodeMetaApi,
	saveProjectMetaApi,
} from "../../lib/adenda-api"
import {
	type ContractConfig,
	type NodeView,
	fetchUsdcBalance,
	getAdendaConfig,
	getConfig,
} from "../../lib/adenda-client"
import { parseAdendaError } from "../../lib/adenda-errors"
import { USDC_SCALE, parseUsdc } from "../../lib/adenda-format"
import { exportProjectBundle, importProjectBundle } from "../../lib/adenda-meta"
import { findActorByPublicKey } from "../../lib/testnet-signer"
import {
	type ContextoTxTablero,
	ejecutarAprobarNodo,
	ejecutarCancelarProyecto,
	ejecutarClaimNodo,
	ejecutarCobroLote,
	ejecutarDisputaNodo,
	ejecutarEntregaNodo,
	ejecutarFinalizarEntrega,
	ejecutarPushGenesisBell,
	ejecutarResolverDisputa,
} from "./accionesTablero"

export function stroopsToInputString(stroops: bigint): string {
	const whole = stroops / USDC_SCALE
	const rem = stroops % USDC_SCALE
	if (rem === 0n) return whole.toString()
	const frac = rem.toString().padStart(7, "0").replace(/0+$/, "")
	return `${whole.toString()}.${frac}`
}

export function useTableroProyecto(pidParam: string | undefined) {
	const queryClient = useQueryClient()
	const { address, signTransaction, updateBalances, actors, selectActor } =
		useWallet()
	const { addNotification } = useNotification()
	const fileInputRef = useRef<HTMLInputElement>(null)
	const cfg = getAdendaConfig()

	const pid = useMemo(() => {
		if (!pidParam || !/^\d+$/.test(pidParam)) return undefined
		const val = BigInt(pidParam)
		return val > 0n ? val : undefined
	}, [pidParam])

	const { dashboard, project, amendments, isLoading, error, refetch } =
		useDashboard(pid)
	const {
		projectMeta,
		disputes,
		getNode: getNodeMetaFromBundle,
		getAmendment: getAmendmentMetaFromBundle,
	} = useProjectMeta(pid)
	const role = useRole(project, dashboard?.nodes)
	const { data: contractConfig } = useQuery<ContractConfig>({
		queryKey: contractConfigQueryKey(),
		enabled: Boolean(cfg.adendaContractId),
		staleTime: 5 * 60_000,
		queryFn: () => getConfig(),
	})
	const hasDraftNodes = Boolean(
		dashboard?.nodes.some((n) => n.status === "Draft"),
	)
	const bellWatcher = useBellWatcher(pid, 0n, { enabled: pid != null })

	const vaultBalanceQuery = useQuery<bigint>({
		queryKey: ["adenda", "vault-balance", cfg.adendaContractId],
		enabled:
			pid != null &&
			dashboard?.vault_balance == null &&
			Boolean(cfg.adendaContractId) &&
			Boolean(cfg.usdcContractId),
		refetchInterval: 8_000,
		queryFn: () => fetchUsdcBalance(cfg.adendaContractId),
	})

	const vaultBalance = dashboard?.vault_balance ?? vaultBalanceQuery.data ?? 0n

	const unallocatedVault = useMemo(() => {
		if (!dashboard) return 0n
		const allocatedNodes = dashboard.nodes
			.filter((n) => n.status !== "Released" && n.status !== "Cancelled")
			.reduce((sum, n) => sum + n.funded_amount, 0n)
		const allocatedAmendments = amendments
			.filter((a) => !a.executed)
			.reduce((sum, a) => sum + a.funded_so_far, 0n)
		const totalAllocated = allocatedNodes + allocatedAmendments
		return vaultBalance > totalAllocated ? vaultBalance - totalAllocated : 0n
	}, [dashboard, amendments, vaultBalance])

	const [, setMetaVersion] = useState(0)
	const [wizardOpen, setWizardOpen] = useState(false)
	const [cancelModalOpen, setCancelModalOpen] = useState(false)
	const [selectedNodeId, setSelectedNodeId] = useState<bigint | null>(null)
	const [busyAction, setBusyAction] = useState<string | null>(null)
	const [pushAmountInput, setPushAmountInput] = useState("")
	const [drawerTitle, setDrawerTitle] = useState("")
	const [drawerDesc, setDrawerDesc] = useState("")
	const [drawerEvidences, setDrawerEvidences] = useState("")

	const totalDraftDeficit = useMemo(() => {
		if (!dashboard) return 0n
		return dashboard.nodes
			.filter((n) => n.status === "Draft" && n.amount > n.funded_amount)
			.reduce((sum, n) => sum + (n.amount - n.funded_amount), 0n)
	}, [dashboard])

	const selectedNode = useMemo(
		() =>
			selectedNodeId != null
				? (dashboard?.nodes.find((n) => n.id === selectedNodeId) ?? null)
				: null,
		[dashboard, selectedNodeId],
	)

	const cancelPreview = useMemo(() => {
		if (!dashboard) {
			return { toPay: 0n, approvedCount: 0, toRefund: 0n, cancelCount: 0 }
		}
		let toPay = 0n
		let approvedCount = 0
		let toRefund = 0n
		let cancelCount = 0
		for (const n of dashboard.nodes) {
			if (n.status === "Approved") {
				toPay += n.amount
				approvedCount++
			} else if (
				n.status === "Draft" ||
				n.status === "Funded" ||
				n.status === "Delivered" ||
				n.status === "Disputed"
			) {
				toRefund += n.funded_amount
				cancelCount++
			}
		}
		return { toPay, approvedCount, toRefund, cancelCount }
	}, [dashboard])

	const funderActor = useMemo(
		() => (project ? findActorByPublicKey(project.funder) : null),
		[project],
	)
	const bellOperatorActor = useMemo(() => {
		if (role.platformAdmin) {
			const exact = findActorByPublicKey(role.platformAdmin)
			if (exact) return exact
		}
		return actors.find((a) => a.id === "pm") ?? null
	}, [role.platformAdmin, actors])

	const handleSwitchActor = (id: string, label: string) => {
		selectActor(id)
		addNotification(`Ahora actúas como ${label}.`, "primary")
	}

	const invalidateAll = async () => {
		if (pid == null) return
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: dashboardQueryKey(pid) }),
			queryClient.invalidateQueries({ queryKey: bellWatcherQueryKey(pid, 0n) }),
			queryClient.invalidateQueries({ queryKey: projectMetaQueryKey(pid) }),
			queryClient.invalidateQueries({
				queryKey: ["adenda", "vault-balance", cfg.adendaContractId],
			}),
		])
	}

	const runTx = async (
		key: string,
		fn: (ctx: ContextoTxTablero) => Promise<void>,
	): Promise<void> => {
		if (pid == null) return
		if (!address) {
			addNotification(
				"Selecciona un usuario Testnet en el selector superior para firmar.",
				"warning",
			)
			return
		}
		setBusyAction(key)
		try {
			await fn({ pid, address, signTransaction, addNotification })
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			addNotification(parseAdendaError(err).message, "error")
		} finally {
			setBusyAction(null)
		}
	}

	const openNodeDrawer = (nodeId: bigint) => {
		setSelectedNodeId(nodeId)
		if (pid != null) {
			const meta = getNodeMetaFromBundle(nodeId)
			setDrawerTitle(meta?.title ?? "")
			setDrawerDesc(meta?.description ?? "")
			setDrawerEvidences((meta?.evidenceURIs ?? []).join("\n"))
		}
	}

	const handleSaveNodeMeta = async (e: FormEvent) => {
		e.preventDefault()
		if (pid == null || selectedNodeId == null) return
		const evidenceURIs = drawerEvidences
			.split("\n")
			.map((line) => line.trim())
			.filter(Boolean)
		await saveNodeMetaApi(Number(pid), Number(selectedNodeId), {
			title: drawerTitle.trim() || `Entregable #${selectedNodeId.toString()}`,
			description: drawerDesc.trim() || undefined,
			evidenceURIs,
		})
		setMetaVersion((v) => v + 1)
		await queryClient.invalidateQueries({ queryKey: projectMetaQueryKey(pid) })
		addNotification("Metadatos del entregable guardados.", "success")
		setSelectedNodeId(null)
	}

	const handleExportJson = () => {
		if (pid == null) return
		const blob = new Blob([exportProjectBundle(pid)], {
			type: "application/json",
		})
		const url = URL.createObjectURL(blob)
		const a = document.createElement("a")
		a.href = url
		a.download = `adenda-proyecto-${pid.toString()}.json`
		a.click()
		URL.revokeObjectURL(url)
		addNotification("Metadatos exportados a JSON.", "success")
	}

	const handleImportJson = async (e: ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0]
		if (!file) return
		try {
			const imported = importProjectBundle(await file.text())
			if (imported.project) {
				await saveProjectMetaApi(imported.project.pid, imported.project)
			}
			for (const n of imported.nodes) await saveNodeMetaApi(n.pid, n.nid, n)
			for (const am of imported.amendments) {
				await saveAmendmentMetaApi(am.pid, am.aid, am)
			}
			if (pid != null) {
				await queryClient.invalidateQueries({
					queryKey: projectMetaQueryKey(pid),
				})
			}
			setMetaVersion((v) => v + 1)
			addNotification("Metadatos importados correctamente.", "success")
		} catch (err) {
			addNotification(
				err instanceof Error ? err.message : "Error al importar JSON.",
				"error",
			)
		} finally {
			if (fileInputRef.current) fileInputRef.current.value = ""
		}
	}

	const handleDownloadPdf = async () => {
		if (pid == null || !dashboard || !project) return
		setBusyAction("download-pdf")
		try {
			await downloadProjectReportPdf(Number(pid), {
				dashboard,
				project,
				muxedW: bellWatcher.muxedAddress,
				contractId: cfg.adendaContractId,
				amendments,
			})
			addNotification(
				`Reporte PDF del Proyecto #${pid.toString()} descargado.`,
				"success",
			)
		} catch (err) {
			addNotification(
				err instanceof Error
					? err.message
					: "No se pudo descargar el reporte PDF.",
				"error",
			)
		} finally {
			setBusyAction(null)
		}
	}

	const handleCopyBellAddress = async () => {
		if (!bellWatcher.muxedAddress) return
		try {
			await navigator.clipboard.writeText(bellWatcher.muxedAddress)
			addNotification("Dirección Genesis Bell W… copiada.", "success")
		} catch {
			addNotification("No se pudo copiar la dirección.", "error")
		}
	}

	const handlePushGenesisUsdc = async (e: FormEvent) => {
		e.preventDefault()
		if (!bellWatcher.muxedAddress || !address) {
			addNotification(
				"Cambia al Cliente en el selector superior para enviar USDC.",
				"warning",
			)
			return
		}
		const raw =
			pushAmountInput.trim() || stroopsToInputString(totalDraftDeficit)
		let amount: bigint
		try {
			amount = parseUsdc(raw)
			if (amount <= 0n) throw new Error("El monto debe ser mayor a 0.")
		} catch (err) {
			addNotification(
				err instanceof Error ? err.message : "Monto USDC inválido.",
				"error",
			)
			return
		}
		await runTx("push-genesis", async (ctx) => {
			await ejecutarPushGenesisBell(ctx, bellWatcher.muxedAddress!, amount)
			setPushAmountInput("")
		})
	}

	const handleClaimDeposit = (node: NodeView, claimAmount: bigint) =>
		runTx(`claim-${node.id.toString()}`, (ctx) =>
			ejecutarClaimNodo(ctx, node, claimAmount),
		)
	const handleApproveNode = (node: NodeView) =>
		runTx(`approve-${node.id.toString()}`, (ctx) =>
			ejecutarAprobarNodo(ctx, node),
		)
	const handleReleaseBatch = (nodeIds: bigint[]) =>
		nodeIds.length === 0
			? Promise.resolve()
			: runTx("release-batch", (ctx) => ejecutarCobroLote(ctx, nodeIds))
	const handleSubmitDelivery = (node: NodeView, isRedelivery: boolean) =>
		runTx(`deliver-${node.id.toString()}`, (ctx) =>
			ejecutarEntregaNodo(ctx, node, isRedelivery),
		)
	const handleFinalizeDelivery = (node: NodeView) =>
		runTx(`finalize-${node.id.toString()}`, (ctx) =>
			ejecutarFinalizarEntrega(ctx, node),
		)
	const handleDisputeNode = (node: NodeView, reason: string) =>
		runTx(`dispute-${node.id.toString()}`, (ctx) =>
			ejecutarDisputaNodo(ctx, node, reason),
		)
	const handleResolveDispute = (node: NodeView, approve: boolean) =>
		runTx(`resolve-${node.id.toString()}`, (ctx) =>
			ejecutarResolverDisputa(ctx, node, approve),
		)
	const handleConfirmCancelProject = (byArbiter: boolean) =>
		!project
			? Promise.resolve()
			: runTx(byArbiter ? "cancel-arbiter" : "cancel-2of2", async (ctx) => {
					await ejecutarCancelarProyecto(ctx, project, byArbiter)
					setCancelModalOpen(false)
				})

	return {
		pid,
		fileInputRef,
		dashboard,
		project,
		amendments,
		isLoading,
		error,
		refetch,
		projectMeta,
		disputes,
		getAmendmentMetaFromBundle,
		role,
		contractConfig,
		hasDraftNodes,
		bellWatcher,
		vaultBalance,
		unallocatedVault,
		wizardOpen,
		setWizardOpen,
		cancelModalOpen,
		setCancelModalOpen,
		selectedNodeId,
		setSelectedNodeId,
		selectedNode,
		busyAction,
		pushAmountInput,
		setPushAmountInput,
		drawerTitle,
		setDrawerTitle,
		drawerDesc,
		setDrawerDesc,
		drawerEvidences,
		setDrawerEvidences,
		totalDraftDeficit,
		cancelPreview,
		funderActor,
		bellOperatorActor,
		handleSwitchActor,
		openNodeDrawer,
		handleSaveNodeMeta,
		handleExportJson,
		handleImportJson,
		handleDownloadPdf,
		handleCopyBellAddress,
		handlePushGenesisUsdc,
		handleClaimDeposit,
		handleApproveNode,
		handleReleaseBatch,
		handleSubmitDelivery,
		handleFinalizeDelivery,
		handleDisputeNode,
		handleResolveDispute,
		handleConfirmCancelProject,
	}
}
