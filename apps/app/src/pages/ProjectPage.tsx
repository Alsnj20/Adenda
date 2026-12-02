import { TransactionBuilder, rpc } from "@stellar-scaffold/app-lib/sdk"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import React, { useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { AmendmentWizard } from "../components/AmendmentWizard"
import { DagGraph } from "../components/DagGraph"
import { KpiBar } from "../components/KpiBar"
import { NodeTable } from "../components/NodeTable"
import { RoleBadge } from "../components/RoleBadge"
import styles from "../components/adenda.module.css"
import { bellWatcherQueryKey, useBellWatcher } from "../hooks/useBellWatcher"
import { dashboardQueryKey, useDashboard } from "../hooks/useDashboard"
import { useNotification } from "../hooks/useNotification"
import { projectMetaQueryKey, useProjectMeta } from "../hooks/useProjectMeta"
import { contractConfigQueryKey, useRole } from "../hooks/useRole"
import { useWallet } from "../hooks/useWallet"
import {
	addDisputeLogApi,
	downloadProjectReportPdf,
	saveAmendmentMetaApi,
	saveNodeMetaApi,
	saveProjectMetaApi,
} from "../lib/adenda-api"
import { buildBellPushTransferXdr } from "../lib/adenda-bell"
import {
	type ContractConfig,
	type NodeView,
	type TxSigner,
	approveNode,
	cancelProject,
	claimNodeDeposit,
	disputeNode,
	fetchUsdcBalance,
	finalizeDelivery,
	getAdendaConfig,
	getConfig,
	getLastTxHash,
	releaseBatch,
	resolveDispute,
	submitDelivery,
} from "../lib/adenda-client"
import { parseAdendaError } from "../lib/adenda-errors"
import {
	USDC_SCALE,
	formatDeadline,
	formatUsdc,
	parseUsdc,
	shortAddr,
} from "../lib/adenda-format"
import { sha256Hex } from "../lib/adenda-hash"
import {
	exportProjectBundle,
	importProjectBundle,
} from "../lib/adenda-meta"
import { findActorByPublicKey } from "../lib/testnet-signer"

function stroopsToInputString(stroops: bigint): string {
	const whole = stroops / USDC_SCALE
	const rem = stroops % USDC_SCALE
	if (rem === 0n) return whole.toString()
	const frac = rem.toString().padStart(7, "0").replace(/0+$/, "")
	return `${whole.toString()}.${frac}`
}

const ProjectPage: React.FC = () => {
	const { pid: pidParam } = useParams<{ pid: string }>()
	const navigate = useNavigate()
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

	const vaultBalance =
		dashboard?.vault_balance ?? vaultBalanceQuery.data ?? 0n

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
				? dashboard?.nodes.find((n) => n.id === selectedNodeId) ?? null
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

	const makeSigner = (): TxSigner => {
		if (!address) {
			throw new Error("Selecciona un usuario Testnet en el selector superior para firmar.")
		}
		return {
			publicKey: address,
			signTransaction: (xdrStr, opts) => signTransaction(xdrStr, opts),
		}
	}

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

	const openNodeDrawer = (nodeId: bigint) => {
		setSelectedNodeId(nodeId)
		if (pid != null) {
			const meta = getNodeMetaFromBundle(nodeId)
			setDrawerTitle(meta?.title ?? "")
			setDrawerDesc(meta?.description ?? "")
			setDrawerEvidences((meta?.evidenceURIs ?? []).join("\n"))
		}
	}

	const handleSaveNodeMeta = async (e: React.FormEvent) => {
		e.preventDefault()
		if (pid == null || selectedNodeId == null) return
		const evidenceURIs = drawerEvidences
			.split("\n")
			.map((line) => line.trim())
			.filter(Boolean)

		await saveNodeMetaApi(Number(pid), Number(selectedNodeId), {
			title:
				drawerTitle.trim() || `Entregable #${selectedNodeId.toString()}`,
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
		const json = exportProjectBundle(pid)
		const blob = new Blob([json], { type: "application/json" })
		const url = URL.createObjectURL(blob)
		const a = document.createElement("a")
		a.href = url
		a.download = `adenda-proyecto-${pid.toString()}.json`
		a.click()
		URL.revokeObjectURL(url)
		addNotification("Metadatos exportados a JSON.", "success")
	}

	const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0]
		if (!file) return
		try {
			const text = await file.text()
			const imported = importProjectBundle(text)
			if (imported.project) {
				await saveProjectMetaApi(imported.project.pid, imported.project)
			}
			for (const n of imported.nodes) {
				await saveNodeMetaApi(n.pid, n.nid, n)
			}
			for (const am of imported.amendments) {
				await saveAmendmentMetaApi(am.pid, am.aid, am)
			}
			if (pid != null) {
				await queryClient.invalidateQueries({ queryKey: projectMetaQueryKey(pid) })
			}
			setMetaVersion((v) => v + 1)
			addNotification("Metadatos importados correctamente.", "success")
		} catch (err) {
			addNotification(
				err instanceof Error ? err.message : "Error al importar JSON.",
				"error",
			)
		} finally {
			if (fileInputRef.current) {
				fileInputRef.current.value = ""
			}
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

	const handlePushGenesisUsdc = async (e: React.FormEvent) => {
		e.preventDefault()
		if (!bellWatcher.muxedAddress || !address) {
			addNotification("Cambia al Cliente en el selector superior para enviar USDC.", "warning")
			return
		}
		const rawAmount =
			pushAmountInput.trim() || stroopsToInputString(totalDraftDeficit)
		let amount: bigint
		try {
			amount = parseUsdc(rawAmount)
			if (amount <= 0n) throw new Error("El monto debe ser mayor a 0.")
		} catch (err) {
			addNotification(
				err instanceof Error ? err.message : "Monto USDC inválido.",
				"error",
			)
			return
		}

		setBusyAction("push-genesis")
		try {
			const xdrStr = await buildBellPushTransferXdr({
				rpcUrl: cfg.rpcUrl,
				networkPassphrase: cfg.networkPassphrase,
				usdcContractId: cfg.usdcContractId,
				fromAddress: address,
				muxedContractAddress: bellWatcher.muxedAddress,
				amount,
				allowHttp: cfg.allowHttp,
			})

			const { signedTxXdr } = await signTransaction(xdrStr, {
				networkPassphrase: cfg.networkPassphrase,
				address,
			})

			const server = new rpc.Server(cfg.rpcUrl, {
				allowHttp: Boolean(cfg.allowHttp),
			})
			const signedTx = TransactionBuilder.fromXDR(
				signedTxXdr,
				cfg.networkPassphrase,
			)
			const sendResp = await server.sendTransaction(signedTx)
			if (sendResp.status === "ERROR") {
				const parsed = parseAdendaError(sendResp.errorResult ?? sendResp)
				throw new Error(parsed.message)
			}

			const deadline = Date.now() + 30_000
			let confirmed = false
			while (Date.now() < deadline) {
				const txResp = await server.getTransaction(sendResp.hash)
				if (txResp.status === rpc.Api.GetTransactionStatus.SUCCESS) {
					confirmed = true
					break
				}
				if (txResp.status === rpc.Api.GetTransactionStatus.FAILED) {
					const parsed = parseAdendaError(txResp.resultXdr ?? txResp)
					throw new Error(parsed.message)
				}
				await new Promise((r) => setTimeout(r, 1500))
			}

			if (!confirmed) {
				throw new Error(
					`Transacción enviada (${sendResp.hash}) pero agotó el tiempo de confirmación.`,
				)
			}

			setPushAmountInput("")
			addNotification(
				`Depósito push de ${formatUsdc(amount, { compact: true })} enviado a la Bóveda Bell W…`,
				"success",
				{ txHash: sendResp.hash },
			)
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			const parsed = parseAdendaError(err)
			addNotification(parsed.message, "error")
		} finally {
			setBusyAction(null)
		}
	}

	const handleClaimDeposit = async (node: NodeView, claimAmount: bigint) => {
		if (pid == null) return
		setBusyAction(`claim-${node.id.toString()}`)
		try {
			const signer = makeSigner()
			const { txHash } = await claimNodeDeposit(signer, pid, node.id, claimAmount)
			addNotification(
				`Depósito de ${formatUsdc(claimAmount, { compact: true })} confirmado para el entregable #${node.id.toString()}.`,
				"success",
				{ txHash },
			)
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			addNotification(parseAdendaError(err).message, "error")
		} finally {
			setBusyAction(null)
		}
	}

	const handleApproveNode = async (node: NodeView) => {
		if (pid == null || !address) return
		setBusyAction(`approve-${node.id.toString()}`)
		try {
			const { txHash } = await approveNode({
				projectId: pid,
				nodeId: node.id,
				approver: address,
				signTransaction,
			})
			addNotification(
				`Visto bueno registrado para el entregable #${node.id.toString()}.`,
				"success",
				{ txHash },
			)
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			addNotification(parseAdendaError(err).message, "error")
		} finally {
			setBusyAction(null)
		}
	}

	const handleReleaseBatch = async (nodeIds: bigint[]) => {
		if (pid == null || !address || nodeIds.length === 0) return
		setBusyAction("release-batch")
		try {
			const { txHash } = await releaseBatch({
				projectId: pid,
				nodeIds,
				sourceAddress: address,
				signTransaction,
			})
			addNotification(
				`Cobro completado para ${nodeIds.length} entregable(s) hacia sus proveedores.`,
				"success",
				{ txHash },
			)
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			addNotification(parseAdendaError(err).message, "error")
		} finally {
			setBusyAction(null)
		}
	}

	const handleSubmitDelivery = async (
		node: NodeView,
		isRedelivery: boolean,
	) => {
		if (pid == null || !address) return
		setBusyAction(`deliver-${node.id.toString()}`)
		try {
			const actorLabel =
				findActorByPublicKey(address)?.label || shortAddr(address)
			const note = isRedelivery
				? "Re-entrega corregida enviada on-chain (reinicia ventana de revisión de 7 días)."
				: "Entrega enviada on-chain (inicia ventana de revisión de 7 días)."
			const evidenceHash = await sha256Hex({
				pid: Number(pid),
				nid: Number(node.id),
				actor: actorLabel,
				action: "deliver",
				note,
				evidenceUri: "",
			})
			await submitDelivery({
				projectId: pid,
				nodeId: node.id,
				payee: address,
				evidenceHash,
				signTransaction,
			})
			const txHash = getLastTxHash() ?? undefined
			await addDisputeLogApi(Number(pid), Number(node.id), {
				actor: actorLabel,
				action: "deliver",
				note,
			})
			addNotification(
				isRedelivery
					? `Re-entrega del entregable #${node.id.toString()} registrada. Ventana de 7 días reiniciada.`
					: `Entregable #${node.id.toString()} marcado como entregado. Ventana de revisión de 7 días iniciada.`,
				"success",
				txHash ? { txHash } : undefined,
			)
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			addNotification(parseAdendaError(err).message, "error")
		} finally {
			setBusyAction(null)
		}
	}

	const handleFinalizeDelivery = async (node: NodeView) => {
		if (pid == null || !address) return
		setBusyAction(`finalize-${node.id.toString()}`)
		try {
			await finalizeDelivery({
				projectId: pid,
				nodeId: node.id,
				sourceAddress: address,
				signTransaction,
			})
			const txHash = getLastTxHash() ?? undefined
			addNotification(
				`Auto-aprobación (7d) completada para el entregable #${node.id.toString()}.`,
				"success",
				txHash ? { txHash } : undefined,
			)
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			addNotification(parseAdendaError(err).message, "error")
		} finally {
			setBusyAction(null)
		}
	}

	const handleDisputeNode = async (node: NodeView, reason: string) => {
		if (pid == null || !address) return
		setBusyAction(`dispute-${node.id.toString()}`)
		try {
			const actorLabel =
				findActorByPublicKey(address)?.label || shortAddr(address)
			const evidenceHash = await sha256Hex({
				pid: Number(pid),
				nid: Number(node.id),
				actor: actorLabel,
				action: "dispute",
				note: reason,
				evidenceUri: "",
			})
			await disputeNode({
				projectId: pid,
				nodeId: node.id,
				funder: address,
				evidenceHash,
				signTransaction,
			})
			const txHash = getLastTxHash() ?? undefined
			await addDisputeLogApi(Number(pid), Number(node.id), {
				actor: actorLabel,
				action: "dispute",
				note: reason,
			})
			addNotification(
				`Entrega #${node.id.toString()} objetada. El entregable quedó congelado en disputa.`,
				"warning",
				txHash ? { txHash } : undefined,
			)
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			addNotification(parseAdendaError(err).message, "error")
		} finally {
			setBusyAction(null)
		}
	}

	const handleResolveDispute = async (node: NodeView, approve: boolean) => {
		if (pid == null || !address) return
		setBusyAction(`resolve-${node.id.toString()}`)
		try {
			await resolveDispute({
				projectId: pid,
				nodeId: node.id,
				approve,
				arbiter: address,
				signTransaction,
			})
			const txHash = getLastTxHash() ?? undefined
			const actorLabel =
				findActorByPublicKey(address)?.label || shortAddr(address)
			await addDisputeLogApi(Number(pid), Number(node.id), {
				actor: actorLabel,
				action: "resolve",
				note: approve
					? "Árbitro resolvió la disputa aprobando el entregable."
					: "Árbitro devolvió el entregable a estado Fondeado para corrección.",
			})
			addNotification(
				approve
					? `Disputa #${node.id.toString()} resuelta: entregable aprobado por el Árbitro.`
					: `Disputa #${node.id.toString()} resuelta: entregable devuelto a Fondeado.`,
				"success",
				txHash ? { txHash } : undefined,
			)
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			addNotification(parseAdendaError(err).message, "error")
		} finally {
			setBusyAction(null)
		}
	}

	const handleConfirmCancelProject = async (byArbiter: boolean) => {
		if (pid == null || !address || !project) return
		setBusyAction(byArbiter ? "cancel-arbiter" : "cancel-2of2")
		try {
			const extraSignerSecrets: string[] = []
			if (!byArbiter) {
				const adminActor = findActorByPublicKey(project.admin)
				const funderActor = findActorByPublicKey(project.funder)
				if (address !== project.admin && adminActor) {
					extraSignerSecrets.push(adminActor.secret)
				}
				if (address !== project.funder && funderActor) {
					extraSignerSecrets.push(funderActor.secret)
				}
			}

			const { refunded, txHash } = await cancelProject({
				projectId: pid,
				byArbiter,
				sourceAddress: address,
				signTransaction,
				extraSignerSecrets,
			})
			setCancelModalOpen(false)
			addNotification(
				`Proyecto cancelado${byArbiter ? " por Árbitro" : " (2-de-2 PM + Cliente)"}. Reembolso al Funder: ${formatUsdc(refunded, { compact: true })}.`,
				"success",
				{ txHash },
			)
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			addNotification(parseAdendaError(err).message, "error")
		} finally {
			setBusyAction(null)
		}
	}

	if (pid == null) {
		return (
			<div className={styles.sectionCard}>
				<div className={`${styles.alertBox} ${styles.alertError}`}>
					ID de proyecto inválido: <code>{pidParam}</code>.
				</div>
				<div style={{ marginTop: "1rem" }}>
					<Link to="/" className={styles.btn}>
						Volver al inicio
					</Link>
				</div>
			</div>
		)
	}

	if (isLoading && !dashboard) {
		return (
			<div className={styles.sectionCard}>
				<div className={styles.emptyState}>
					Cargando tablero del Proyecto #{pid.toString()} desde Stellar RPC...
				</div>
			</div>
		)
	}

	if (error || !dashboard || !project) {
		const msg = error ? parseAdendaError(error).message : "Proyecto no encontrado."
		return (
			<div className={styles.sectionCard}>
				<div className={`${styles.alertBox} ${styles.alertError}`} role="alert">
					{msg}
				</div>
				<div
					style={{ display: "flex", gap: "0.75rem", marginTop: "1rem" }}
				>
					<button
						type="button"
						className={styles.btn}
						onClick={() => void refetch()}
					>
						Reintentar
					</button>
					<Link to="/" className={styles.btn}>
						Volver al inicio
					</Link>
				</div>
			</div>
		)
	}

	const sortedAmendments = [...amendments].sort((a, b) => {
		if (a.executed !== b.executed) return a.executed ? 1 : -1
		return Number(b.id - a.id)
	})

	const isCancelled = Boolean(
		project.cancelled ||
			(dashboard.nodes.length > 0 &&
				dashboard.nodes.every((n) => n.status === "Cancelled")),
	)
	const adminActor = findActorByPublicKey(project.admin)
	const arbiterActor = project.arbiter
		? findActorByPublicKey(project.arbiter)
		: null

	return (
		<div className={styles.pageStack}>
			<header className={styles.pageHeader}>
				<div>
					<div className={styles.pageTitleRow}>
						<h1 className={styles.pageTitle}>
							{projectMeta?.name || `Proyecto #${pid.toString()}`}
						</h1>
						<RoleBadge role={role} />
						<span
							className={`${styles.badge} ${
								project.payout_mode === "AllOrNothing"
									? styles.badgeYellow
									: styles.badgeIndigo
							}`}
						>
							{project.payout_mode === "AllOrNothing"
								? "Modo: Todo o nada"
								: "Modo: Por entregables"}
						</span>
						{contractConfig && (
							<span className={`${styles.badge} ${styles.badgeGray}`}>
								Comisión: {(contractConfig.fee_bps / 100).toFixed(2)}%
							</span>
						)}
						{isCancelled && (
							<span className={`${styles.badge} ${styles.badgeGray}`}>
								⚪ Cancelado y reembolsado
							</span>
						)}
					</div>
					<p className={styles.sectionSubtitle}>
						Proyecto #{pid.toString()} · PM:{" "}
						<strong>{adminActor?.label || shortAddr(project.admin)}</strong> · Cliente:{" "}
						<strong>
							{projectMeta?.client || funderActor?.label || shortAddr(project.funder)}
						</strong>
						{project.arbiter && (
							<>
								{" "}· Árbitro:{" "}
								<strong>{arbiterActor?.label || shortAddr(project.arbiter)}</strong>
							</>
						)}
					</p>
				</div>

				<div className={styles.headerActions}>
					{role.isAdmin && !isCancelled && (
						<button
							type="button"
							className={`${styles.btn} ${styles.btnPrimary}`}
							onClick={() => setWizardOpen(true)}
							disabled={Boolean(busyAction)}
						>
							+ Nueva Adenda
						</button>
					)}

					<button
						type="button"
						className={`${styles.btn} ${styles.btnPrimary}`}
						onClick={() => void handleDownloadPdf()}
						disabled={Boolean(busyAction)}
					>
						{busyAction === "download-pdf"
							? "Generando PDF…"
							: "📄 Reporte PDF"}
					</button>

					<button
						type="button"
						className={styles.btn}
						onClick={handleExportJson}
					>
						Exportar JSON
					</button>

					<button
						type="button"
						className={styles.btn}
						onClick={() => fileInputRef.current?.click()}
					>
						Importar JSON
					</button>
					<input
						ref={fileInputRef}
						type="file"
						accept="application/json"
						onChange={(e) => void handleImportJson(e)}
						style={{ display: "none" }}
					/>

					{(role.canCancelAsArbiter || role.canCancel2of2) && !isCancelled && (
						<button
							type="button"
							className={`${styles.btn} ${styles.btnDanger}`}
							onClick={() => setCancelModalOpen(true)}
							disabled={Boolean(busyAction)}
						>
							Cancelar proyecto
						</button>
					)}
				</div>
			</header>

			{isCancelled && (
				<div className={styles.alertBox} role="status">
					<strong>⚪ Proyecto cancelado y reembolsado:</strong> los entregables
					aprobados se liquidaron a sus proveedores y los fondos restantes fueron
					devueltos automáticamente al Cliente.
				</div>
			)}

			<KpiBar
				dashboard={dashboard}
				vaultBalance={vaultBalance}
				unallocatedVault={unallocatedVault}
			/>

			{hasDraftNodes && !isCancelled && (
				<section
					className={styles.bellBanner}
					aria-label="Fondeo Bell del proyecto"
				>
					<div className={styles.bellTopRow}>
						<div>
							<strong style={{ fontSize: "0.96rem" }}>
								Bóveda Bell del proyecto (W…)
							</strong>
							<div className={styles.helperText}>
								Faltante por fondear:{" "}
								<strong>
									{formatUsdc(totalDraftDeficit, { compact: true })}
								</strong>{" "}
								· Depósitos detectados en Bell:{" "}
								<strong>{bellWatcher.deposits.length}</strong> (
								{formatUsdc(bellWatcher.totalDetectedAmount, { compact: true })}
								)
							</div>
						</div>

						{bellWatcher.muxedAddress && (
							<button
								type="button"
								className={`${styles.btn} ${styles.btnSm}`}
								onClick={() => void handleCopyBellAddress()}
							>
								Copiar W…
							</button>
						)}
					</div>

					<div className={styles.bellAddressBox}>
						{bellWatcher.muxedAddress || "Dirección Bell W… no disponible"}
					</div>

					<div className={styles.bellTopRow}>
						{role.isFunder && bellWatcher.muxedAddress ? (
							<form
								onSubmit={(e) => void handlePushGenesisUsdc(e)}
								className={styles.bellControls}
							>
								<input
									type="text"
									className={styles.bellInput}
									value={pushAmountInput}
									onChange={(e) => setPushAmountInput(e.target.value)}
									placeholder={
										totalDraftDeficit > 0n
											? stroopsToInputString(totalDraftDeficit)
											: "Monto USDC"
									}
									aria-label="Monto USDC a enviar a dirección W"
									disabled={Boolean(busyAction)}
								/>
								<button
									type="submit"
									className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
									disabled={Boolean(busyAction)}
								>
									{busyAction === "push-genesis"
										? "Enviando USDC…"
										: "Enviar USDC a W…"}
								</button>
							</form>
						) : (
							<div className={styles.actionRow}>
								<span className={styles.helperText}>
									{role.canClaim && unallocatedVault > 0n
										? `Hay ${formatUsdc(unallocatedVault, { compact: true })} disponibles en la bóveda: usa [Confirmar depósito Bell] en la tabla inferior.`
										: "Envía USDC como Cliente a esta dirección W… o cambia al Operador Bell para confirmar un depósito."}
								</span>
								{!role.isFunder && funderActor && (
									<button
										type="button"
										className={styles.switchActorBtn}
										onClick={() =>
											handleSwitchActor(funderActor.id, funderActor.label)
										}
									>
										👤 Cambiar a {funderActor.label}
									</button>
								)}
								{unallocatedVault > 0n && !role.canClaim && bellOperatorActor && (
									<button
										type="button"
										className={styles.switchActorBtn}
										onClick={() =>
											handleSwitchActor(
												bellOperatorActor.id,
												bellOperatorActor.label,
											)
										}
									>
										👤 Cambiar a PM / Operador Bell
									</button>
								)}
							</div>
						)}
					</div>
				</section>
			)}

			<DagGraph
				projectId={pid}
				nodes={dashboard.nodes}
				selectedNodeId={selectedNodeId}
				onSelectNode={openNodeDrawer}
			/>

			<NodeTable
				projectId={pid}
				project={project}
				nodes={dashboard.nodes}
				role={role}
				unallocatedVault={unallocatedVault}
				busyAction={busyAction}
				onSelectNode={openNodeDrawer}
				onClaimDeposit={handleClaimDeposit}
				onApproveNode={handleApproveNode}
				onReleaseBatch={handleReleaseBatch}
				onSubmitDelivery={handleSubmitDelivery}
				onFinalizeDelivery={handleFinalizeDelivery}
				onDisputeNode={handleDisputeNode}
				onResolveDispute={handleResolveDispute}
			/>

			<section className={styles.sectionCard}>
				<div className={styles.sectionHeader}>
					<div>
						<h2 className={styles.sectionTitle}>
							Adendas pendientes e historial
						</h2>
						<p className={styles.sectionSubtitle}>
							Cada adenda agrupa cambios atómicos, firmas requeridas y su propia
							dirección Bell <code>W(pid, aid)</code>.
						</p>
					</div>
					{role.isAdmin && (
						<button
							type="button"
							className={`${styles.btn} ${styles.btnSm}`}
							onClick={() => setWizardOpen(true)}
						>
							+ Proponer adenda
						</button>
					)}
				</div>

				{sortedAmendments.length === 0 ? (
					<div className={styles.emptyState}>
						Aún no se han propuesto adendas para este proyecto.
					</div>
				) : (
					<div className={styles.amendmentGrid}>
						{sortedAmendments.map((am) => {
							const meta = getAmendmentMetaFromBundle(am.id)
							const sigCount = am.signatures.length
							const reqCount = am.required_signers.length
							return (
								<Link
									key={am.id.toString()}
									to={`/p/${pid.toString()}/a/${am.id.toString()}`}
									className={styles.amendmentCard}
								>
									<div className={styles.amendmentMetaRow}>
										<strong>Adenda #{am.id.toString()}</strong>
										<span
											className={`${styles.badge} ${
												am.executed ? styles.badgeGreen : styles.badgeYellow
											}`}
										>
											{am.executed ? "Ejecutada" : "Pendiente"}
										</span>
									</div>

									<div style={{ fontWeight: 650, fontSize: "0.95rem" }}>
										{meta?.title || `Adenda #${am.id.toString()}`}
									</div>

									{meta?.rationale && (
										<div
											style={{
												fontSize: "0.82rem",
												color: "var(--adenda-text-secondary)",
											}}
										>
											{meta.rationale}
										</div>
									)}

									<div className={styles.amendmentMetaRow}>
										<span>
											Firmas: <strong>{sigCount}</strong> / {reqCount}
										</span>
										<span>
											Fondeo:{" "}
											<strong>
												{formatUsdc(am.funded_so_far, { compact: true })}
											</strong>{" "}
											/ {formatUsdc(am.required_funding, { compact: true })}
										</span>
									</div>
								</Link>
							)
						})}
					</div>
				)}
			</section>

			{selectedNode && (
				<div
					className={styles.drawerBackdrop}
					onClick={() => setSelectedNodeId(null)}
					role="presentation"
				>
					<aside
						className={styles.drawerPanel}
						onClick={(e) => e.stopPropagation()}
						aria-label="Detalle del entregable"
					>
						<div className={styles.drawerHeader}>
							<div>
								<h2 className={styles.sectionTitle}>
									Entregable #{selectedNode.id.toString()}
								</h2>
								<div className={styles.monoMuted}>
									Payee: {shortAddr(selectedNode.payee)}
								</div>
							</div>
							<button
								type="button"
								className={`${styles.btn} ${styles.btnGhost} ${styles.btnSm}`}
								onClick={() => setSelectedNodeId(null)}
							>
								Cerrar ✕
							</button>
						</div>

						<div className={styles.alertBox}>
							<div>
								<strong>Estado on-chain:</strong> {selectedNode.status}
								{selectedNode.blocked ? " (Bloqueado)" : ""}
							</div>
							<div>
								<strong>Fondeo:</strong>{" "}
								{formatUsdc(selectedNode.funded_amount)} /{" "}
								{formatUsdc(selectedNode.amount)}
							</div>
							<div>
								<strong>Fecha límite:</strong>{" "}
								{formatDeadline(selectedNode.deadline)}
							</div>
							<div>
								<strong>Dependencias:</strong>{" "}
								{selectedNode.dependencies &&
								selectedNode.dependencies.length > 0
									? selectedNode.dependencies
											.map((d) => `#${d.toString()}`)
											.join(", ")
									: "Ninguna (raíz)"}
							</div>
							{selectedNode.delivered_at != null &&
								selectedNode.delivered_at > 0n && (
									<div>
										<strong>Entregado el:</strong>{" "}
										{formatDeadline(selectedNode.delivered_at)}
									</div>
								)}
							{selectedNode.review_deadline != null &&
								selectedNode.review_deadline > 0n && (
									<div>
										<strong>Fin revisión 7d:</strong>{" "}
										{formatDeadline(selectedNode.review_deadline)}
									</div>
								)}
						</div>

						{(() => {
							const nodeDisputes = disputes.filter(
								(d) => d.nid === Number(selectedNode.id),
							)
							return (
								<div style={{ marginTop: "0.75rem", marginBottom: "0.75rem" }}>
									<div
										style={{
											fontWeight: 700,
											fontSize: "0.86rem",
											marginBottom: "0.4rem",
										}}
									>
										Historial de entregas y disputas ({nodeDisputes.length})
									</div>
									{nodeDisputes.length === 0 ? (
										<div className={styles.helperText}>
											Sin registros de entregas ni disputas todavía.
										</div>
									) : (
										<div
											style={{
												display: "flex",
												flexDirection: "column",
												gap: "0.45rem",
												maxHeight: "180px",
												overflowY: "auto",
											}}
										>
											{nodeDisputes.map((entry) => (
												<div
													key={entry.id}
													style={{
														padding: "0.5rem 0.65rem",
														borderRadius: "8px",
														border: "1px solid var(--adenda-border)",
														background: "var(--adenda-bg-subtle, #f8fafc)",
														fontSize: "0.82rem",
													}}
												>
													<div
														style={{
															display: "flex",
															justifyContent: "space-between",
															gap: "0.5rem",
															fontWeight: 600,
														}}
													>
														<span>
															{entry.action === "deliver"
																? "📦 Entrega"
																: entry.action === "dispute"
																	? "⚠️ Disputa"
																	: "⚖️ Resolución"}{" "}
															· {entry.actor}
														</span>
														<span className={styles.helperText}>
															{new Date(entry.createdAt).toLocaleString("es-CL", {
																dateStyle: "short",
																timeStyle: "short",
															})}
														</span>
													</div>
													<div style={{ marginTop: "0.2rem" }}>{entry.note}</div>
													{entry.evidenceUri && (
														<div className={styles.monoMuted}>
															{entry.evidenceUri}
														</div>
													)}
												</div>
											))}
										</div>
									)}
								</div>
							)
						})()}

						<form
							onSubmit={(e) => void handleSaveNodeMeta(e)}
							style={{
								display: "flex",
								flexDirection: "column",
								gap: "0.9rem",
							}}
						>
							<div className={styles.field}>
								<label className={styles.label} htmlFor="drawer-title">
									Título (local)
								</label>
								<input
									id="drawer-title"
									type="text"
									value={drawerTitle}
									onChange={(e) => setDrawerTitle(e.target.value)}
									placeholder={`Entregable #${selectedNode.id.toString()}`}
								/>
							</div>

							<div className={styles.field}>
								<label className={styles.label} htmlFor="drawer-desc">
									Descripción / alcance (local)
								</label>
								<textarea
									id="drawer-desc"
									rows={3}
									className={styles.textarea}
									value={drawerDesc}
									onChange={(e) => setDrawerDesc(e.target.value)}
									placeholder="Notas del entregable..."
								/>
							</div>

							<div className={styles.field}>
								<label className={styles.label} htmlFor="drawer-evidence">
									Evidencias / URLs (una por línea)
								</label>
								<textarea
									id="drawer-evidence"
									rows={3}
									className={styles.textarea}
									value={drawerEvidences}
									onChange={(e) => setDrawerEvidences(e.target.value)}
									placeholder="https://github.com/...\nhttps://figma.com/..."
								/>
							</div>

							<div
								style={{
									display: "flex",
									justifyContent: "flex-end",
									gap: "0.5rem",
								}}
							>
								<button
									type="button"
									className={styles.btn}
									onClick={() => setSelectedNodeId(null)}
								>
									Cancelar
								</button>
								<button
									type="submit"
									className={`${styles.btn} ${styles.btnPrimary}`}
								>
									Guardar metadatos
								</button>
							</div>
						</form>
					</aside>
				</div>
			)}

			{cancelModalOpen && (
				<div
					className={styles.backdrop}
					onClick={() => setCancelModalOpen(false)}
					role="presentation"
				>
					<div
						className={styles.modalCard}
						onClick={(e) => e.stopPropagation()}
						role="dialog"
						aria-modal="true"
						aria-labelledby="cancel-modal-title"
					>
						<h2 id="cancel-modal-title" className={styles.sectionTitle}>
							Confirmar cancelación del proyecto
						</h2>
						<p className={styles.sectionSubtitle} style={{ margin: 0 }}>
							Esta acción es irreversible on-chain. El contrato liquidará
							automáticamente los nodos aprobados y devolverá al Funder los
							fondos bloqueados de nodos pendientes.
						</p>

						<div className={styles.alertBox}>
							<div>
								<strong>Pago a proveedores (nodos Approved):</strong>{" "}
								{formatUsdc(cancelPreview.toPay)} ({cancelPreview.approvedCount}{" "}
								nodo{cancelPreview.approvedCount === 1 ? "" : "s"})
							</div>
							<div>
								<strong>Reembolso al Funder (Draft / Funded):</strong>{" "}
								{formatUsdc(cancelPreview.toRefund)} ({cancelPreview.cancelCount}{" "}
								nodo{cancelPreview.cancelCount === 1 ? "" : "s"})
							</div>
						</div>

						<div
							style={{
								display: "flex",
								justifyContent: "flex-end",
								gap: "0.6rem",
								flexWrap: "wrap",
							}}
						>
							<button
								type="button"
								className={styles.btn}
								onClick={() => setCancelModalOpen(false)}
								disabled={
									busyAction === "cancel-arbiter" ||
									busyAction === "cancel-2of2"
								}
							>
								Volver
							</button>
							{role.canCancelAsArbiter && (
								<button
									type="button"
									className={`${styles.btn} ${styles.btnDangerSolid}`}
									onClick={() => void handleConfirmCancelProject(true)}
									disabled={
										busyAction === "cancel-arbiter" ||
										busyAction === "cancel-2of2"
									}
								>
									{busyAction === "cancel-arbiter"
										? "Cancelando como Árbitro..."
										: "Cancelar como Árbitro"}
								</button>
							)}
							{role.canCancel2of2 && (
								<button
									type="button"
									className={`${styles.btn} ${styles.btnDangerSolid}`}
									onClick={() => void handleConfirmCancelProject(false)}
									disabled={
										busyAction === "cancel-arbiter" ||
										busyAction === "cancel-2of2"
									}
								>
									{busyAction === "cancel-2of2"
										? "Firmando 2-de-2..."
										: "Cancelar 2-de-2 (PM + Cliente)"}
								</button>
							)}
						</div>
					</div>
				</div>
			)}

			<AmendmentWizard
				projectId={pid}
				project={project}
				dashboard={dashboard}
				isOpen={wizardOpen}
				onClose={() => setWizardOpen(false)}
				onCreated={(aid) =>
					navigate(`/p/${pid.toString()}/a/${aid.toString()}`)
				}
			/>
		</div>
	)
}

export default ProjectPage
