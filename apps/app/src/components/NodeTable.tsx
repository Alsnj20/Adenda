import React, { useMemo, useState } from "react"
import { useNotification } from "../hooks/useNotification"
import type { ProjectRole } from "../hooks/useRole"
import { useWallet } from "../hooks/useWallet"
import type { NodeStatus, NodeView, Project } from "../lib/adenda-client"
import { formatDeadline, formatUsdc, shortAddr } from "../lib/adenda-format"
import { type SemaphoreColor, getNodeSemaphore } from "../lib/adenda-graph"
import { getNodeMeta } from "../lib/adenda-meta"
import { findActorByPublicKey } from "../lib/testnet-signer"
import styles from "./adenda.module.css"

export interface NodeTableProps {
	projectId: bigint
	project?: Project
	nodes: readonly NodeView[]
	role: ProjectRole
	unallocatedVault: bigint
	busyAction?: string | null
	onSelectNode: (nodeId: bigint) => void
	onClaimDeposit: (node: NodeView, claimAmount: bigint) => Promise<void>
	onApproveNode: (node: NodeView) => Promise<void>
	onReleaseBatch: (nodeIds: bigint[]) => Promise<void>
	onSubmitDelivery?: (node: NodeView, isRedelivery: boolean) => Promise<void>
	onFinalizeDelivery?: (node: NodeView) => Promise<void>
	onDisputeNode?: (node: NodeView, reason: string) => Promise<void>
	onResolveDispute?: (node: NodeView, approve: boolean) => Promise<void>
}

const DOT_CLASS: Record<SemaphoreColor, string | undefined> = {
	green: styles.dotGreen,
	yellow: styles.dotYellow,
	red: styles.dotRed,
	gray: styles.dotGray,
}

const STATUS_BADGE: Record<NodeStatus, { label: string; cls: string | undefined }> = {
	Draft: { label: "Sin fondear", cls: styles.badgeRed },
	Funded: { label: "Fondeado", cls: styles.badgeYellow },
	Delivered: { label: "📦 Entregado · revisión 7d", cls: styles.badgeYellow },
	Disputed: { label: "⚠️ En Disputa", cls: styles.badgeRed },
	Approved: { label: "Con visto bueno", cls: styles.badgeGreen },
	Released: { label: "Cobrado", cls: styles.badgeGreen },
	Cancelled: { label: "Cancelado", cls: styles.badgeGray },
}

function formatReviewCountdown(reviewDeadline?: bigint): {
	text: string
	expired: boolean
} {
	if (reviewDeadline == null || reviewDeadline <= 0n) {
		return { text: "revisión 7d activa", expired: false }
	}
	const nowSec = Math.floor(Date.now() / 1000)
	const remaining = Number(reviewDeadline) - nowSec
	if (remaining <= 0) {
		return { text: "7d vencidos — listo para auto-aprobar", expired: true }
	}
	const days = Math.floor(remaining / 86_400)
	const hours = Math.floor((remaining % 86_400) / 3_600)
	const mins = Math.floor((remaining % 3_600) / 60)
	if (days > 0) {
		return { text: `quedan ${days}d ${hours}h`, expired: false }
	}
	if (hours > 0) {
		return { text: `quedan ${hours}h ${mins}m`, expired: false }
	}
	return { text: `quedan ${Math.max(1, mins)}m`, expired: false }
}

function getContextualAlert(
	node: NodeView,
	nodeMap: Map<string, NodeView>,
): { label: string; cls: string | undefined } {
	if (node.status === "Cancelled") {
		return { label: "Cancelado", cls: styles.badgeGray }
	}
	if (node.status === "Released") {
		return { label: "Pagado", cls: styles.badgeGreen }
	}
	if (node.status === "Approved") {
		return { label: "Listo para cobrar", cls: styles.badgeGreen }
	}
	if (node.status === "Delivered") {
		const cd = formatReviewCountdown(node.review_deadline)
		return {
			label: cd.text,
			cls: cd.expired ? styles.badgeGreen : styles.badgeYellow,
		}
	}
	if (node.status === "Disputed") {
		return {
			label: "Congelado hasta corrección o resolución",
			cls: styles.badgeRed,
		}
	}
	if (node.status === "Draft") {
		return {
			label: node.funded_amount > 0n ? "Fondeo parcial" : "Falta fondeo",
			cls: node.funded_amount > 0n ? styles.badgeYellow : styles.badgeRed,
		}
	}
	// Funded
	if (node.blocked) {
		const blockingDep = (node.dependencies ?? []).find((depId) => {
			const dep = nodeMap.get(depId.toString())
			return dep && dep.status !== "Approved" && dep.status !== "Released"
		})
		return {
			label:
				blockingDep != null
					? `Depende de #${blockingDep.toString()}`
					: "Espera entrega previa",
			cls: styles.badgeYellow,
		}
	}
	return { label: "Listo para entrega / visto bueno", cls: styles.badgeIndigo }
}

export const NodeTable: React.FC<NodeTableProps> = ({
	projectId,
	project,
	nodes,
	role,
	unallocatedVault,
	busyAction,
	onSelectNode,
	onClaimDeposit,
	onApproveNode,
	onReleaseBatch,
	onSubmitDelivery,
	onFinalizeDelivery,
	onDisputeNode,
	onResolveDispute,
}) => {
	const { actors, selectActor } = useWallet()
	const { addNotification } = useNotification()
	const [selectedForRelease, setSelectedForRelease] = useState<string[]>([])

	const funderActor = useMemo(
		() => (project ? findActorByPublicKey(project.funder) : null),
		[project],
	)

	const arbiterActor = useMemo(
		() => (project?.arbiter ? findActorByPublicKey(project.arbiter) : null),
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

	const nodeMap = useMemo(() => {
		const map = new Map<string, NodeView>()
		for (const n of nodes) {
			map.set(n.id.toString(), n)
		}
		return map
	}, [nodes])

	const approvedIds = useMemo(
		() => nodes.filter((n) => n.status === "Approved").map((n) => n.id.toString()),
		[nodes],
	)

	// Keep selection strictly scoped to currently Approved nodes
	const activeSelectedIds = useMemo(
		() => selectedForRelease.filter((id) => approvedIds.includes(id)),
		[selectedForRelease, approvedIds],
	)

	const toggleSelect = (idStr: string) => {
		setSelectedForRelease((prev) =>
			prev.includes(idStr)
				? prev.filter((item) => item !== idStr)
				: [...prev, idStr],
		)
	}

	const toggleSelectAllApproved = () => {
		if (activeSelectedIds.length === approvedIds.length) {
			setSelectedForRelease([])
		} else {
			setSelectedForRelease(approvedIds)
		}
	}

	const handleReleaseSelected = async () => {
		const idsToRelease =
			activeSelectedIds.length > 0 ? activeSelectedIds : approvedIds
		if (idsToRelease.length === 0) return
		await onReleaseBatch(idsToRelease.map((id) => BigInt(id)))
		setSelectedForRelease([])
	}

	const isBusy = Boolean(busyAction)
	const showReleaseControls = approvedIds.length > 0
	const effectiveReleaseCount =
		activeSelectedIds.length > 0 ? activeSelectedIds.length : approvedIds.length

	return (
		<section className={styles.sectionCard}>
			<div className={styles.sectionHeader}>
				<div>
					<h2 className={styles.sectionTitle}>Entregables del proyecto</h2>
					<p className={styles.sectionSubtitle}>
						Haz clic en una fila para ver evidencias o agregar notas.
					</p>
				</div>

				{showReleaseControls && (
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							alignItems: "flex-end",
							gap: "0.35rem",
						}}
					>
						<div className={styles.actionRow}>
							<button
								type="button"
								className={`${styles.btn} ${styles.btnSm}`}
								onClick={toggleSelectAllApproved}
								disabled={isBusy || !role.canRelease}
							>
								{activeSelectedIds.length === approvedIds.length
									? "Deseleccionar aprobados"
									: `Seleccionar aprobados (${approvedIds.length})`}
							</button>
							<button
								type="button"
								className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
								disabled={isBusy || !role.canRelease || effectiveReleaseCount === 0}
								onClick={() => void handleReleaseSelected()}
							>
								{busyAction === "release-batch"
									? "Cobrando…"
									: `Cobrar entregables aprobados (${effectiveReleaseCount})`}
							</button>
						</div>
						<span className={styles.helperText}>
							Cualquier proveedor puede cobrar una vez que el Cliente dio el visto bueno
						</span>
					</div>
				)}
			</div>

			{activeSelectedIds.length > 0 && role.canRelease && (
				<div className={styles.batchBar}>
					<span>
						<strong>{activeSelectedIds.length}</strong> entregable
						{activeSelectedIds.length === 1 ? "" : "s"} listo
						{activeSelectedIds.length === 1 ? "" : "s"} para cobro directo a los
						proveedores.
					</span>
					<button
						type="button"
						className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
						disabled={isBusy}
						onClick={() => void handleReleaseSelected()}
					>
						{busyAction === "release-batch"
							? "Cobrando…"
							: `Cobrar entregables aprobados (${activeSelectedIds.length})`}
					</button>
				</div>
			)}

			{nodes.length === 0 ? (
				<div className={styles.emptyState}>
					Aún no hay entregables en este proyecto.
				</div>
			) : (
				<div className={styles.tableWrap}>
					<table className={styles.table}>
						<thead>
							<tr>
								{showReleaseControls && (
									<th style={{ width: 34 }} aria-label="Seleccionar" />
								)}
								<th>Estado</th>
								<th>Entregable / Proveedor</th>
								<th>Fondeo</th>
								<th>Fecha límite</th>
								<th>Situación</th>
								<th>Acciones</th>
							</tr>
						</thead>
						<tbody>
							{nodes.map((node) => {
								const idStr = node.id.toString()
								const semaphore = getNodeSemaphore(node)
								const statusInfo = STATUS_BADGE[node.status]
								const meta = getNodeMeta(projectId, node.id)
								const alert = getContextualAlert(node, nodeMap)
								const isMyNode = role.payeeNodeIds.some((pid) => pid === node.id)
								const payeeActor = findActorByPublicKey(node.payee)

								const deficit =
									node.amount > node.funded_amount
										? node.amount - node.funded_amount
										: 0n
								const isClaimableState =
									node.status === "Draft" &&
									deficit > 0n &&
									unallocatedVault > 0n
								const claimAmount =
									unallocatedVault < deficit ? unallocatedVault : deficit
								const isFundedReady =
									node.status === "Funded" && !node.blocked
								const isDelivered = node.status === "Delivered"
								const isDisputed = node.status === "Disputed"
								const reviewInfo = isDelivered
									? formatReviewCountdown(node.review_deadline)
									: null
								const canAutoFinalize = Boolean(
									isDelivered && reviewInfo?.expired,
								)
								const canSelectForBatch =
									role.canRelease && node.status === "Approved"

								const handlePromptDispute = () => {
									if (!onDisputeNode) return
									const reason = window.prompt(
										`Motivo de la objeción para #${idStr} (${meta?.title || "entregable"}):`,
										"",
									)
									if (reason === null) return
									const cleaned = reason.trim()
									if (!cleaned) {
										addNotification(
											"Ingresa un motivo breve para objetar la entrega.",
											"warning",
										)
										return
									}
									void onDisputeNode(node, cleaned)
								}

								return (
									<tr
										key={idStr}
										onClick={() => onSelectNode(node.id)}
									>
										{showReleaseControls && (
											<td
												onClick={(e) => e.stopPropagation()}
												style={{ textAlign: "center" }}
											>
												{canSelectForBatch ? (
													<input
														type="checkbox"
														aria-label={`Seleccionar entregable #${idStr} para cobrar`}
														checked={activeSelectedIds.includes(idStr)}
														onChange={() => toggleSelect(idStr)}
														disabled={isBusy}
													/>
												) : null}
											</td>
										)}

										<td>
											<div
												style={{
													display: "inline-flex",
													alignItems: "center",
													gap: "0.45rem",
												}}
											>
												<span className={`${styles.dot} ${DOT_CLASS[semaphore]}`} />
												<span className={`${styles.badge} ${statusInfo.cls}`}>
													{statusInfo.label}
												</span>
											</div>
										</td>

										<td>
											<div className={styles.nodeTitleCell}>
												#{idStr} · {meta?.title || `Entregable #${idStr}`}
											</div>
											<div className={styles.monoMuted}>
												{payeeActor ? payeeActor.label : shortAddr(node.payee)}
												{isMyNode ? " (Tú)" : ""}
											</div>
										</td>

										<td>
											<div style={{ fontWeight: 600 }}>
												{formatUsdc(node.funded_amount, { compact: true })} /{" "}
												{formatUsdc(node.amount, { compact: true })}
											</div>
										</td>

										<td style={{ whiteSpace: "nowrap" }}>
											{formatDeadline(node.deadline)}
										</td>

										<td>
											<span className={`${styles.badge} ${alert.cls}`}>
												{alert.label}
											</span>
										</td>

										<td onClick={(e) => e.stopPropagation()}>
											<div
												className={styles.actionRow}
												style={{
													flexDirection: "column",
													alignItems: "flex-start",
													gap: "0.3rem",
												}}
											>
												{isClaimableState && (
													<>
														{role.canClaim ? (
															<button
																type="button"
																className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
																disabled={isBusy}
																onClick={() =>
																	void onClaimDeposit(node, claimAmount)
																}
															>
																{busyAction === `claim-${idStr}`
																	? "Confirmando…"
																	: `Confirmar depósito Bell (${formatUsdc(claimAmount, { compact: true })})`}
															</button>
														) : bellOperatorActor ? (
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
																👤 Cambiar a Operador Bell
															</button>
														) : (
															<span className={styles.helperText}>
																Solo el Operador Bell puede confirmar el depósito
															</span>
														)}
													</>
												)}

												{isFundedReady && (
													<>
														{onSubmitDelivery &&
															(isMyNode ? (
																<button
																	type="button"
																	className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
																	disabled={isBusy}
																	title="Registra la entrega on-chain e inicia la ventana de revisión de 7 días"
																	onClick={() => void onSubmitDelivery(node, false)}
																>
																	{busyAction === `deliver-${idStr}`
																		? "Entregando…"
																		: "📦 Marcar entregado"}
																</button>
															) : payeeActor ? (
																<button
																	type="button"
																	className={styles.switchActorBtn}
																	onClick={() =>
																		handleSwitchActor(
																			payeeActor.id,
																			payeeActor.label,
																		)
																	}
																>
																	👤 Cambiar a {payeeActor.label}
																</button>
															) : null)}

														{role.canApprove ? (
															<button
																type="button"
																className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
																disabled={isBusy}
																title="El Cliente confirma directamente que el entregable está listo para cobrarse"
																onClick={() => void onApproveNode(node)}
															>
																{busyAction === `approve-${idStr}`
																	? "Guardando…"
																	: "Dar visto bueno"}
															</button>
														) : funderActor ? (
															<button
																type="button"
																className={styles.switchActorBtn}
																title="El Cliente confirma que el entregable está listo para cobrarse"
																onClick={() =>
																	handleSwitchActor(
																		funderActor.id,
																		funderActor.label,
																	)
																}
															>
																👤 Cambiar a {funderActor.label}
															</button>
														) : (
															<span className={styles.helperText}>
																El Cliente confirma que el entregable está listo para cobrarse
															</span>
														)}
													</>
												)}

												{isDelivered && (
													<>
														{role.isFunder ? (
															<>
																<button
																	type="button"
																	className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
																	disabled={isBusy}
																	onClick={() => void onApproveNode(node)}
																>
																	{busyAction === `approve-${idStr}`
																		? "Guardando…"
																		: "Dar visto bueno"}
																</button>
																{onDisputeNode && !reviewInfo?.expired && (
																	<button
																		type="button"
																		className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
																		disabled={isBusy}
																		onClick={handlePromptDispute}
																	>
																		{busyAction === `dispute-${idStr}`
																			? "Objetando…"
																			: "⚠️ Objetar entrega"}
																	</button>
																)}
															</>
														) : funderActor ? (
															<button
																type="button"
																className={styles.switchActorBtn}
																onClick={() =>
																	handleSwitchActor(
																		funderActor.id,
																		funderActor.label,
																	)
																}
															>
																👤 Cambiar a {funderActor.label}
															</button>
														) : null}

														{canAutoFinalize && onFinalizeDelivery && (
															<button
																type="button"
																className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
																disabled={isBusy}
																title="Cualquier usuario puede auto-aprobar tras vencer los 7 días de revisión"
																onClick={() => void onFinalizeDelivery(node)}
															>
																{busyAction === `finalize-${idStr}`
																	? "Auto-aprobando…"
																	: "⏱️ Auto-aprobar (7d)"}
															</button>
														)}
													</>
												)}

												{isDisputed && (
													<>
														{onSubmitDelivery &&
															(isMyNode ? (
																<button
																	type="button"
																	className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
																	disabled={isBusy}
																	title="Re-entrega corregida: reinicia la ventana de revisión de 7 días"
																	onClick={() => void onSubmitDelivery(node, true)}
																>
																	{busyAction === `deliver-${idStr}`
																		? "Re-entregando…"
																		: "📦 Re-entregar corregido"}
																</button>
															) : payeeActor ? (
																<button
																	type="button"
																	className={styles.switchActorBtn}
																	onClick={() =>
																		handleSwitchActor(
																			payeeActor.id,
																			payeeActor.label,
																		)
																	}
																>
																	👤 Cambiar a {payeeActor.label}
																</button>
															) : null)}

														{role.isFunder ? (
															<button
																type="button"
																className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
																disabled={isBusy}
																title="Resuelve la disputa amigablemente dando visto bueno sin árbitro"
																onClick={() => void onApproveNode(node)}
															>
																{busyAction === `approve-${idStr}`
																	? "Guardando…"
																	: "Dar visto bueno"}
															</button>
														) : funderActor ? (
															<button
																type="button"
																className={styles.switchActorBtn}
																onClick={() =>
																	handleSwitchActor(
																		funderActor.id,
																		funderActor.label,
																	)
																}
															>
																👤 Cambiar a {funderActor.label}
															</button>
														) : null}

														{onResolveDispute &&
															(role.isArbiter ? (
																<>
																	<button
																		type="button"
																		className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
																		disabled={isBusy}
																		onClick={() => void onResolveDispute(node, true)}
																	>
																		{busyAction === `resolve-${idStr}`
																			? "Resolviendo…"
																			: "⚖️ Aprobar"}
																	</button>
																	<button
																		type="button"
																		className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
																		disabled={isBusy}
																		onClick={() => void onResolveDispute(node, false)}
																	>
																		{busyAction === `resolve-${idStr}`
																			? "Resolviendo…"
																			: "⚖️ Devolver a fondeado"}
																	</button>
																</>
															) : arbiterActor ? (
																<button
																	type="button"
																	className={styles.switchActorBtn}
																	onClick={() =>
																		handleSwitchActor(
																			arbiterActor.id,
																			arbiterActor.label,
																		)
																	}
																>
																	👤 Cambiar a {arbiterActor.label}
																</button>
															) : null)}
													</>
												)}

												{node.status === "Approved" && (
													<button
														type="button"
														className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
														disabled={isBusy || !role.canRelease}
														title="Cualquier proveedor puede cobrar una vez que el Cliente dio el visto bueno"
														onClick={() => void onReleaseBatch([node.id])}
													>
														{busyAction === "release-batch"
															? "Cobrando…"
															: "Cobrar"}
													</button>
												)}

												{!isClaimableState &&
													!isFundedReady &&
													!isDelivered &&
													!isDisputed &&
													node.status !== "Approved" && (
														<span className={styles.helperText}>—</span>
													)}
											</div>
										</td>
									</tr>
								)
							})}
						</tbody>
					</table>
				</div>
			)}
		</section>
	)
}

export default NodeTable
