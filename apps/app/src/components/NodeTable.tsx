import { type FC, useMemo, useState } from "react"
import { AccionesEntregable } from "../features/tablero/AccionesEntregable"
import { useNotification } from "../hooks/useNotification"
import { type ProjectRole } from "../hooks/useRole"
import { useWallet } from "../hooks/useWallet"
import {
	type NodeStatus,
	type NodeView,
	type Project,
} from "../lib/adenda-client"
import { formatDeadline, formatUsdc, shortAddr } from "../lib/adenda-format"
import { type SemaphoreColor, getNodeSemaphore } from "../lib/adenda-graph"
import { getNodeMeta } from "../lib/adenda-meta"
import { findActorByPublicKey } from "../lib/testnet-signer"
import { botonPrimario, botonSecundario, panel } from "../styles/controles"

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

const DOT_CLASS: Record<SemaphoreColor, string> = {
	green: "bg-progreso",
	yellow: "bg-revision-texto",
	red: "bg-riesgo-texto",
	gray: "bg-texto-secundario",
}

const STATUS_BADGE: Record<NodeStatus, { label: string; cls: string }> = {
	Draft: { label: "Sin fondear", cls: "bg-riesgo-fondo text-riesgo-texto" },
	Funded: { label: "Fondeado", cls: "bg-revision-fondo text-revision-texto" },
	Delivered: {
		label: "Entregado · 7d",
		cls: "bg-revision-fondo text-revision-texto",
	},
	Disputed: { label: "En disputa", cls: "bg-riesgo-fondo text-riesgo-texto" },
	Approved: {
		label: "Con visto bueno",
		cls: "bg-exito-fondo text-exito-texto",
	},
	Released: { label: "Cobrado", cls: "bg-exito-fondo text-exito-texto" },
	Cancelled: {
		label: "Cancelado",
		cls: "bg-fondo text-texto-secundario border border-borde",
	},
}

function formatReviewCountdown(reviewDeadline?: bigint): {
	text: string
	expired: boolean
} {
	if (reviewDeadline == null || reviewDeadline <= 0n) {
		return { text: "revisión 7d activa", expired: false }
	}
	const remaining = Number(reviewDeadline) - Math.floor(Date.now() / 1000)
	if (remaining <= 0) {
		return { text: "7d vencidos — listo para auto-aprobar", expired: true }
	}
	const days = Math.floor(remaining / 86_400)
	const hours = Math.floor((remaining % 86_400) / 3_600)
	const mins = Math.floor((remaining % 3_600) / 60)
	if (days > 0) return { text: `quedan ${days}d ${hours}h`, expired: false }
	if (hours > 0) return { text: `quedan ${hours}h ${mins}m`, expired: false }
	return { text: `quedan ${Math.max(1, mins)}m`, expired: false }
}

function getContextualAlert(
	node: NodeView,
	nodeMap: Map<string, NodeView>,
): { label: string; cls: string } {
	if (node.status === "Cancelled") {
		return { label: "Cancelado", cls: "bg-fondo text-texto-secundario" }
	}
	if (node.status === "Released") {
		return { label: "Pagado", cls: "bg-exito-fondo text-exito-texto" }
	}
	if (node.status === "Approved") {
		return {
			label: "Listo para cobrar",
			cls: "bg-exito-fondo text-exito-texto",
		}
	}
	if (node.status === "Delivered") {
		const cd = formatReviewCountdown(node.review_deadline)
		return {
			label: cd.text,
			cls: cd.expired
				? "bg-exito-fondo text-exito-texto"
				: "bg-revision-fondo text-revision-texto",
		}
	}
	if (node.status === "Disputed") {
		return {
			label: "Congelado en disputa",
			cls: "bg-riesgo-fondo text-riesgo-texto",
		}
	}
	if (node.status === "Draft") {
		return {
			label: node.funded_amount > 0n ? "Fondeo parcial" : "Falta fondeo",
			cls:
				node.funded_amount > 0n
					? "bg-revision-fondo text-revision-texto"
					: "bg-riesgo-fondo text-riesgo-texto",
		}
	}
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
			cls: "bg-revision-fondo text-revision-texto",
		}
	}
	return {
		label: "Listo para entrega / visto bueno",
		cls: "bg-fondo text-texto border border-borde",
	}
}

export const NodeTable: FC<NodeTableProps> = ({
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
		for (const n of nodes) map.set(n.id.toString(), n)
		return map
	}, [nodes])

	const approvedIds = useMemo(
		() =>
			nodes.filter((n) => n.status === "Approved").map((n) => n.id.toString()),
		[nodes],
	)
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
		setSelectedForRelease(
			activeSelectedIds.length === approvedIds.length ? [] : approvedIds,
		)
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

	const filas = nodes.map((node) => {
		const idStr = node.id.toString()
		const meta = getNodeMeta(projectId, node.id)
		const deficit =
			node.amount > node.funded_amount ? node.amount - node.funded_amount : 0n
		const isDelivered = node.status === "Delivered"
		const reviewInfo = isDelivered
			? formatReviewCountdown(node.review_deadline)
			: null

		return {
			node,
			idStr,
			titulo: meta?.title || `Entregable #${idStr}`,
			semaphore: getNodeSemaphore(node),
			statusInfo: STATUS_BADGE[node.status],
			alert: getContextualAlert(node, nodeMap),
			isMyNode: role.payeeNodeIds.some((pid) => pid === node.id),
			payeeActor: findActorByPublicKey(node.payee),
			isClaimableState:
				node.status === "Draft" && deficit > 0n && unallocatedVault > 0n,
			claimAmount: unallocatedVault < deficit ? unallocatedVault : deficit,
			isFundedReady: node.status === "Funded" && !node.blocked,
			isDelivered,
			isDisputed: node.status === "Disputed",
			reviewExpired: Boolean(reviewInfo?.expired),
			canSelectForBatch: role.canRelease && node.status === "Approved",
			handlePromptDispute: () => {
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
			},
		}
	})

	return (
		<section className={`${panel} grid min-w-0 gap-4 md:p-6`}>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 className="m-0 font-marca text-lg font-bold text-texto">
						Entregables y pagos
					</h2>
					<p className="mt-1 mb-0 text-sm text-texto-secundario">
						Selecciona cualquier entregable para ver evidencias, historial o
						editar notas locales.
					</p>
				</div>

				{showReleaseControls && (
					<div className="flex flex-col items-start gap-1.5 md:items-end">
						<div className="flex flex-wrap gap-2">
							<button
								type="button"
								className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
								onClick={toggleSelectAllApproved}
								disabled={isBusy || !role.canRelease}
							>
								{activeSelectedIds.length === approvedIds.length
									? "Deseleccionar aprobados"
									: `Seleccionar aprobados (${approvedIds.length})`}
							</button>
							<button
								type="button"
								className={`${botonPrimario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
								disabled={
									isBusy || !role.canRelease || effectiveReleaseCount === 0
								}
								onClick={() => void handleReleaseSelected()}
							>
								{busyAction === "release-batch"
									? "Cobrando…"
									: `Cobrar aprobados (${effectiveReleaseCount})`}
							</button>
						</div>
						<span className="text-xs text-texto-secundario">
							Cualquier proveedor puede cobrar tras el visto bueno del Cliente.
						</span>
					</div>
				)}
			</div>

			{nodes.length === 0 ? (
				<p className="m-0 rounded-control bg-fondo p-4 text-sm text-texto-secundario">
					Aún no hay entregables en este proyecto.
				</p>
			) : (
				<>
					{/* Mobile cards (< md) */}
					<div className="grid gap-3 md:hidden">
						{filas.map((f) => (
							<article
								key={f.idStr}
								className="grid gap-3 rounded-panel border border-borde bg-fondo p-4"
							>
								<div className="flex flex-wrap items-start justify-between gap-2">
									<div className="flex items-start gap-2">
										{f.canSelectForBatch && (
											<input
												type="checkbox"
												className="mt-1 size-4 accent-foco"
												aria-label={`Seleccionar entregable #${f.idStr} para cobrar`}
												checked={activeSelectedIds.includes(f.idStr)}
												onChange={() => toggleSelect(f.idStr)}
												disabled={isBusy}
											/>
										)}
										<div>
											<button
												type="button"
												className="cursor-pointer border-0 bg-transparent p-0 text-start font-marca text-base font-bold text-texto underline-offset-4 hover:underline"
												onClick={() => onSelectNode(f.node.id)}
											>
												#{f.idStr} · {f.titulo}
											</button>
											<p className="mt-0.5 mb-0 font-etiqueta text-xs text-texto-secundario">
												{f.payeeActor
													? f.payeeActor.label
													: shortAddr(f.node.payee)}
												{f.isMyNode ? " (Tú)" : ""}
											</p>
										</div>
									</div>
									<span
										className={`inline-flex items-center gap-1.5 rounded-control px-2 py-0.5 text-xs font-semibold ${f.statusInfo.cls}`}
									>
										<span
											className={`size-2 rounded-full ${DOT_CLASS[f.semaphore]}`}
										/>
										{f.statusInfo.label}
									</span>
								</div>

								<dl className="m-0 grid grid-cols-2 gap-2 text-xs tabular-nums [&_dd]:m-0 [&_dd]:mt-0.5 [&_dd]:font-semibold [&_dd]:text-texto [&_dt]:text-texto-secundario">
									<div>
										<dt>Fondeo</dt>
										<dd>
											{formatUsdc(f.node.funded_amount, { compact: true })} /{" "}
											{formatUsdc(f.node.amount, { compact: true })}
										</dd>
									</div>
									<div>
										<dt>Fecha límite</dt>
										<dd>{formatDeadline(f.node.deadline)}</dd>
									</div>
								</dl>

								<span
									className={`w-fit rounded-control px-2 py-0.5 text-xs font-semibold ${f.alert.cls}`}
								>
									{f.alert.label}
								</span>

								<div className="border-t border-borde pt-2">
									<AccionesEntregable
										node={f.node}
										role={role}
										isMyNode={f.isMyNode}
										isBusy={isBusy}
										busyAction={busyAction}
										isClaimableState={f.isClaimableState}
										claimAmount={f.claimAmount}
										isFundedReady={f.isFundedReady}
										isDelivered={f.isDelivered}
										isDisputed={f.isDisputed}
										reviewExpired={f.reviewExpired}
										payeeActor={f.payeeActor}
										funderActor={funderActor}
										arbiterActor={arbiterActor}
										bellOperatorActor={bellOperatorActor}
										onSwitchActor={handleSwitchActor}
										onClaimDeposit={onClaimDeposit}
										onApproveNode={onApproveNode}
										onReleaseBatch={onReleaseBatch}
										onSubmitDelivery={onSubmitDelivery}
										onFinalizeDelivery={onFinalizeDelivery}
										onPromptDispute={f.handlePromptDispute}
										onResolveDispute={onResolveDispute}
									/>
								</div>
							</article>
						))}
					</div>

					{/* Desktop table (>= md) */}
					<div className="hidden overflow-x-auto md:block">
						<table className="w-full border-collapse text-left text-sm">
							<thead>
								<tr className="border-b border-borde text-xs font-semibold text-texto-secundario">
									{showReleaseControls && (
										<th
											scope="col"
											className="w-9 py-2.5 pr-2"
											aria-label="Seleccionar"
										/>
									)}
									<th scope="col" className="py-2.5 pr-3">
										Estado
									</th>
									<th scope="col" className="py-2.5 pr-3">
										Entregable / Proveedor
									</th>
									<th scope="col" className="py-2.5 pr-3">
										Fondeo
									</th>
									<th scope="col" className="py-2.5 pr-3">
										Vence
									</th>
									<th scope="col" className="py-2.5 pr-3">
										Situación
									</th>
									<th scope="col" className="py-2.5">
										Acciones
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-borde">
								{filas.map((f) => (
									<tr
										key={f.idStr}
										className="cursor-pointer transition hover:bg-fondo/80"
										onClick={() => onSelectNode(f.node.id)}
									>
										{showReleaseControls && (
											<td
												className="py-3 pr-2 text-center"
												onClick={(e) => e.stopPropagation()}
											>
												{f.canSelectForBatch && (
													<input
														type="checkbox"
														className="size-4 accent-foco"
														aria-label={`Seleccionar entregable #${f.idStr} para cobrar`}
														checked={activeSelectedIds.includes(f.idStr)}
														onChange={() => toggleSelect(f.idStr)}
														disabled={isBusy}
													/>
												)}
											</td>
										)}
										<td className="py-3 pr-3 whitespace-nowrap">
											<span
												className={`inline-flex items-center gap-1.5 rounded-control px-2.5 py-1 text-xs font-semibold ${f.statusInfo.cls}`}
											>
												<span
													className={`size-2 rounded-full ${DOT_CLASS[f.semaphore]}`}
												/>
												{f.statusInfo.label}
											</span>
										</td>
										<td className="py-3 pr-3">
											<div className="font-semibold text-texto">
												#{f.idStr} · {f.titulo}
											</div>
											<div className="font-etiqueta text-xs text-texto-secundario">
												{f.payeeActor
													? f.payeeActor.label
													: shortAddr(f.node.payee)}
												{f.isMyNode ? " (Tú)" : ""}
											</div>
										</td>
										<td className="py-3 pr-3 font-semibold whitespace-nowrap tabular-nums">
											{formatUsdc(f.node.funded_amount, { compact: true })} /{" "}
											{formatUsdc(f.node.amount, { compact: true })}
										</td>
										<td className="py-3 pr-3 whitespace-nowrap text-texto-secundario">
											{formatDeadline(f.node.deadline)}
										</td>
										<td className="py-3 pr-3">
											<span
												className={`inline-flex rounded-control px-2.5 py-1 text-xs font-semibold ${f.alert.cls}`}
											>
												{f.alert.label}
											</span>
										</td>
										<td className="py-3" onClick={(e) => e.stopPropagation()}>
											<AccionesEntregable
												node={f.node}
												role={role}
												isMyNode={f.isMyNode}
												isBusy={isBusy}
												busyAction={busyAction}
												isClaimableState={f.isClaimableState}
												claimAmount={f.claimAmount}
												isFundedReady={f.isFundedReady}
												isDelivered={f.isDelivered}
												isDisputed={f.isDisputed}
												reviewExpired={f.reviewExpired}
												payeeActor={f.payeeActor}
												funderActor={funderActor}
												arbiterActor={arbiterActor}
												bellOperatorActor={bellOperatorActor}
												onSwitchActor={handleSwitchActor}
												onClaimDeposit={onClaimDeposit}
												onApproveNode={onApproveNode}
												onReleaseBatch={onReleaseBatch}
												onSubmitDelivery={onSubmitDelivery}
												onFinalizeDelivery={onFinalizeDelivery}
												onPromptDispute={f.handlePromptDispute}
												onResolveDispute={onResolveDispute}
											/>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</>
			)}
		</section>
	)
}

export default NodeTable
