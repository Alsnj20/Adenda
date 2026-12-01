import React, { useMemo, useState } from "react"
import type { ProjectRole } from "../hooks/useRole"
import type { NodeStatus, NodeView } from "../lib/adenda-client"
import { formatDeadline, formatUsdc, shortAddr } from "../lib/adenda-format"
import { type SemaphoreColor, getNodeSemaphore } from "../lib/adenda-graph"
import { getNodeMeta } from "../lib/adenda-meta"
import styles from "./adenda.module.css"

export interface NodeTableProps {
	projectId: bigint
	nodes: readonly NodeView[]
	role: ProjectRole
	unallocatedVault: bigint
	busyAction?: string | null
	onSelectNode: (nodeId: bigint) => void
	onClaimDeposit: (node: NodeView, claimAmount: bigint) => Promise<void>
	onApproveNode: (node: NodeView) => Promise<void>
	onReleaseBatch: (nodeIds: bigint[]) => Promise<void>
}

const DOT_CLASS: Record<SemaphoreColor, string | undefined> = {
	green: styles.dotGreen,
	yellow: styles.dotYellow,
	red: styles.dotRed,
	gray: styles.dotGray,
}

const STATUS_BADGE: Record<NodeStatus, { label: string; cls: string | undefined }> = {
	Draft: { label: "Draft", cls: styles.badgeRed },
	Funded: { label: "Funded", cls: styles.badgeYellow },
	Approved: { label: "Approved", cls: styles.badgeGreen },
	Released: { label: "Released", cls: styles.badgeGreen },
	Cancelled: { label: "Cancelled", cls: styles.badgeGray },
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
		return { label: "Listo para liberar", cls: styles.badgeGreen }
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
					: "Depende de nodo previo",
			cls: styles.badgeYellow,
		}
	}
	return { label: "Listo para aprobar", cls: styles.badgeIndigo }
}

export const NodeTable: React.FC<NodeTableProps> = ({
	projectId,
	nodes,
	role,
	unallocatedVault,
	busyAction,
	onSelectNode,
	onClaimDeposit,
	onApproveNode,
	onReleaseBatch,
}) => {
	const [selectedForRelease, setSelectedForRelease] = useState<string[]>([])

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
						Selecciona una fila para ver evidencias y editar notas locales.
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
									? "Liberando..."
									: `Liberar lote (${effectiveReleaseCount})`}
							</button>
						</div>
						<span className={`${styles.badge} ${styles.badgeTeal}`}>
							Cobro permissionless: cualquier proveedor puede cobrar
						</span>
					</div>
				)}
			</div>

			{activeSelectedIds.length > 0 && role.canRelease && (
				<div className={styles.batchBar}>
					<span>
						<strong>{activeSelectedIds.length}</strong> entregable
						{activeSelectedIds.length === 1 ? "" : "s"} seleccionado
						{activeSelectedIds.length === 1 ? "" : "s"} para pago atómico en
						lote (permissionless).
					</span>
					<button
						type="button"
						className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
						disabled={isBusy}
						onClick={() => void handleReleaseSelected()}
					>
						{busyAction === "release-batch"
							? "Liberando..."
							: `Liberar lote (${activeSelectedIds.length})`}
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
								<th>Alerta</th>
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
								const isApprovableState =
									node.status === "Funded" && !node.blocked
								const canSelectForBatch =
									role.canRelease && node.status === "Approved"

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
														aria-label={`Seleccionar nodo #${idStr} para liberar`}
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
												{shortAddr(node.payee)}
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
												style={{ flexDirection: "column", alignItems: "flex-start", gap: "0.25rem" }}
											>
												{isClaimableState && (
													<>
														<button
															type="button"
															className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
															disabled={isBusy || !role.canClaim}
															title={
																!role.canClaim
																	? "Cambia a PM / Operador Bell en el selector superior"
																	: undefined
															}
															onClick={() =>
																void onClaimDeposit(node, claimAmount)
															}
														>
															{busyAction === `claim-${idStr}`
																? "Reclamando..."
																: `Reclamar depósito (${formatUsdc(claimAmount, { compact: true })})`}
														</button>
														{!role.canClaim && (
															<span className={styles.helperText}>
																Cambia a PM / Operador Bell en el selector superior
															</span>
														)}
													</>
												)}

												{isApprovableState && (
													<>
														<button
															type="button"
															className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
															disabled={isBusy || !role.canApprove}
															title={
																!role.canApprove
																	? "Aprueba el Cliente o el Árbitro"
																	: undefined
															}
															onClick={() => void onApproveNode(node)}
														>
															{busyAction === `approve-${idStr}`
																? "Aprobando..."
																: "Aprobar"}
														</button>
														{!role.canApprove && (
															<span className={styles.helperText}>
																Aprueba el Cliente o el Árbitro
															</span>
														)}
													</>
												)}

												{node.status === "Approved" && (
													<button
														type="button"
														className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
														disabled={isBusy || !role.canRelease}
														onClick={() => void onReleaseBatch([node.id])}
													>
														{busyAction === "release-batch"
															? "Liberando..."
															: "Cobrar / Liberar"}
													</button>
												)}

												{!isClaimableState &&
													!isApprovableState &&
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
