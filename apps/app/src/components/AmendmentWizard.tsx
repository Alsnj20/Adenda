import { useQueryClient } from "@tanstack/react-query"
import React, { useEffect, useMemo, useState } from "react"
import { amendmentQueryKey } from "../hooks/useAmendment"
import { dashboardQueryKey } from "../hooks/useDashboard"
import { useNotification } from "../hooks/useNotification"
import { projectMetaQueryKey } from "../hooks/useProjectMeta"
import { useWallet } from "../hooks/useWallet"
import { saveAmendmentMetaApi } from "../lib/adenda-api"
import {
	type AmendmentImpact,
	type NodeChange,
	type NodeView,
	type Project,
	type ProjectDashboard,
	createAmendment,
	previewImpact,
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
import { getNodeMeta } from "../lib/adenda-meta"
import styles from "./amendment.module.css"

export interface AmendmentWizardProps {
	projectId: bigint
	project: Project
	dashboard: ProjectDashboard
	isOpen: boolean
	onClose: () => void
	onCreated: (amendmentId: bigint) => void
}

interface ExistingNodeDraft {
	selected: boolean
	amountStr: string
	deadlineDate: string
	editDeps: boolean
	deps: bigint[]
}

interface NewNodeDraft {
	key: string
	payee: string
	amountStr: string
	deadlineDate: string
	deps: bigint[]
}

const SECONDS_PER_DAY = 86_400n

function stroopsToInput(stroops: bigint): string {
	const whole = stroops / USDC_SCALE
	const rem = stroops % USDC_SCALE
	if (rem === 0n) return whole.toString()
	const frac = rem.toString().padStart(7, "0").replace(/0+$/, "")
	return `${whole.toString()}.${frac}`
}

function unixToDateInput(unixSec: bigint): string {
	const secs = Number(unixSec)
	if (!Number.isFinite(secs) || secs <= 0) {
		const fallback = new Date(Date.now() + 30 * 86_400_000)
		return fallback.toISOString().slice(0, 10)
	}
	return new Date(secs * 1000).toISOString().slice(0, 10)
}

function dateInputToUnix(dateStr: string): bigint {
	const trimmed = dateStr.trim()
	if (!trimmed) {
		throw new Error("Debes indicar una fecha límite válida.")
	}
	const ms = Date.parse(`${trimmed}T23:59:59Z`)
	if (Number.isNaN(ms)) {
		throw new Error(`Fecha inválida: "${dateStr}"`)
	}
	return BigInt(Math.floor(ms / 1000))
}

function makeDefaultDrafts(
	nodes: readonly NodeView[],
): Record<string, ExistingNodeDraft> {
	const map: Record<string, ExistingNodeDraft> = {}
	for (const n of nodes) {
		map[n.id.toString()] = {
			selected: false,
			amountStr: stroopsToInput(n.amount),
			deadlineDate: unixToDateInput(n.deadline),
			editDeps: false,
			deps: (n.dependencies ?? []).map((d) => BigInt(d)),
		}
	}
	return map
}

export const AmendmentWizard: React.FC<AmendmentWizardProps> = ({
	projectId,
	project,
	dashboard,
	isOpen,
	onClose,
	onCreated,
}) => {
	const { address, signTransaction } = useWallet()
	const { addNotification } = useNotification()
	const queryClient = useQueryClient()

	const editableNodes = useMemo(
		() =>
			dashboard.nodes.filter(
				(n) => n.status !== "Released" && n.status !== "Cancelled",
			),
		[dashboard.nodes],
	)

	const [title, setTitle] = useState("")
	const [rationale, setRationale] = useState("")
	const [existingDrafts, setExistingDrafts] = useState<
		Record<string, ExistingNodeDraft>
	>(() => makeDefaultDrafts(dashboard.nodes))
	const [newNodes, setNewNodes] = useState<NewNodeDraft[]>([])

	const [impact, setImpact] = useState<AmendmentImpact | null>(null)
	const [simulatedChanges, setSimulatedChanges] = useState<NodeChange[] | null>(
		null,
	)
	const [simError, setSimError] = useState<{
		code: number | null
		message: string
	} | null>(null)
	const [isSimulating, setIsSimulating] = useState(false)
	const [isSubmitting, setIsSubmitting] = useState(false)

	useEffect(() => {
		if (!isOpen) return
		setTitle("")
		setRationale("")
		setExistingDrafts(makeDefaultDrafts(dashboard.nodes))
		setNewNodes([])
		setImpact(null)
		setSimulatedChanges(null)
		setSimError(null)
	}, [isOpen, projectId, dashboard.nodes])

	useEffect(() => {
		if (!isOpen) return
		const handleKey = (e: KeyboardEvent) => {
			if (e.key === "Escape" && !isSubmitting && !isSimulating) {
				onClose()
			}
		}
		window.addEventListener("keydown", handleKey)
		return () => window.removeEventListener("keydown", handleKey)
	}, [isOpen, isSubmitting, isSimulating, onClose])

	const hasAndesNodes = useMemo(() => {
		const ids = new Set(editableNodes.map((n) => n.id.toString()))
		return ids.has("1") && ids.has("2") && ids.has("3")
	}, [editableNodes])

	if (!isOpen) return null

	const invalidateSimulation = () => {
		setImpact(null)
		setSimulatedChanges(null)
		setSimError(null)
	}

	const getNodeLabel = (nid: bigint): string => {
		const meta = getNodeMeta(projectId, nid)
		return meta?.title ? `#${nid.toString()} · ${meta.title}` : `Nodo #${nid.toString()}`
	}

	const updateExistingDraft = (
		nidKey: string,
		updater: (prev: ExistingNodeDraft) => ExistingNodeDraft,
	) => {
		invalidateSimulation()
		setExistingDrafts((prev) => {
			const current = prev[nidKey]
			if (!current) return prev
			return { ...prev, [nidKey]: updater(current) }
		})
	}

	const toggleExistingDep = (nidKey: string, depId: bigint) => {
		updateExistingDraft(nidKey, (draft) => {
			const exists = draft.deps.some((d) => d === depId)
			return {
				...draft,
				deps: exists
					? draft.deps.filter((d) => d !== depId)
					: [...draft.deps, depId],
			}
		})
	}

	const handleAddNewNode = () => {
		invalidateSimulation()
		const defaultDate = new Date(Date.now() + 45 * 86_400_000)
			.toISOString()
			.slice(0, 10)
		setNewNodes((prev) => [
			...prev,
			{
				key: `new-${Date.now()}-${prev.length}`,
				payee: "",
				amountStr: "1000",
				deadlineDate: defaultDate,
				deps: [],
			},
		])
	}

	const updateNewNode = (
		key: string,
		updater: (prev: NewNodeDraft) => NewNodeDraft,
	) => {
		invalidateSimulation()
		setNewNodes((prev) => prev.map((n) => (n.key === key ? updater(n) : n)))
	}

	const removeNewNode = (key: string) => {
		invalidateSimulation()
		setNewNodes((prev) => prev.filter((n) => n.key !== key))
	}

	const handleApplyAndesPreset = () => {
		const n1 = editableNodes.find((n) => n.id === 1n)
		const n2 = editableNodes.find((n) => n.id === 2n)
		const n3 = editableNodes.find((n) => n.id === 3n)
		if (!n1 || !n2 || !n3) return

		invalidateSimulation()
		const nextDrafts = makeDefaultDrafts(dashboard.nodes)
		const deltas: Array<{ node: NodeView; addUsdc: bigint }> = [
			{ node: n1, addUsdc: 1000n * USDC_SCALE },
			{ node: n2, addUsdc: 600n * USDC_SCALE },
			{ node: n3, addUsdc: 400n * USDC_SCALE },
		]

		for (const { node, addUsdc } of deltas) {
			const key = node.id.toString()
			const shiftedDeadline = node.deadline + 14n * SECONDS_PER_DAY
			nextDrafts[key] = {
				selected: true,
				amountStr: stroopsToInput(node.amount + addUsdc),
				deadlineDate: unixToDateInput(shiftedDeadline),
				editDeps: false,
				deps: (node.dependencies ?? []).map((d) => BigInt(d)),
			}
		}

		setExistingDrafts(nextDrafts)
		setNewNodes([])
		setTitle("Adenda v2 AndesTech — Reportes PDF")
		setRationale("Reportes PDF ejecutivos para Portal Minero")
	}

	const buildNodeChanges = (): NodeChange[] => {
		const changes: NodeChange[] = []

		for (const node of editableNodes) {
			const draft = existingDrafts[node.id.toString()]
			if (!draft?.selected) continue

			const newAmount = parseUsdc(draft.amountStr)
			const newDeadline = dateInputToUnix(draft.deadlineDate)
			const currentDeadlineDate = unixToDateInput(node.deadline)

			const amountChanged = newAmount !== node.amount
			const deadlineChanged = draft.deadlineDate !== currentDeadlineDate

			changes.push({
				target: node.id,
				payee: null,
				amount: amountChanged ? newAmount : node.amount,
				deadline: deadlineChanged ? newDeadline : node.deadline,
				dependencies: draft.editDeps ? draft.deps : null,
				meta_hash: null,
			})
		}

		for (const item of newNodes) {
			const payee = item.payee.trim()
			if (!payee) {
				throw new Error(
					"Ingresa una dirección Stellar (G…) para el beneficiario del nuevo nodo.",
				)
			}
			const amount = parseUsdc(item.amountStr)
			const deadline = dateInputToUnix(item.deadlineDate)
			changes.push({
				target: null,
				payee,
				amount,
				deadline,
				dependencies: item.deps,
				meta_hash: null,
			})
		}

		if (changes.length === 0) {
			throw new Error(
				"Selecciona al menos un entregable existente o agrega un nuevo nodo.",
			)
		}

		return changes
	}

	const handleSimulate = async () => {
		setSimError(null)
		setImpact(null)
		setSimulatedChanges(null)

		let changes: NodeChange[]
		try {
			changes = buildNodeChanges()
		} catch (err) {
			setSimError({
				code: null,
				message: err instanceof Error ? err.message : String(err),
			})
			return
		}

		setIsSimulating(true)
		try {
			const res = await previewImpact(projectId, changes)
			setImpact(res)
			setSimulatedChanges(changes)
		} catch (err) {
			setSimError(parseAdendaError(err))
		} finally {
			setIsSimulating(false)
		}
	}

	const handleCreate = async () => {
		if (!impact || !simulatedChanges) return
		if (!address) {
			addNotification("Conecta tu wallet de Admin para crear la adenda.", "warning")
			return
		}

		setIsSubmitting(true)
		setSimError(null)
		try {
			const nextVersion = project.version + 1n
			const nextAid = Number(project.amendment_count + 1n)
			const amendTitle =
				title.trim() ||
				`Adenda #${nextAid} · v${project.version.toString()}→v${nextVersion.toString()}`
			const amendRationale =
				rationale.trim() ||
				"Modificación de alcance, presupuesto y fechas del proyecto."
			const metaHash = await sha256Hex({
				pid: Number(projectId),
				aid: nextAid,
				title: amendTitle,
				rationale: amendRationale,
			})
			const { amendmentId, txHash } = await createAmendment({
				projectId,
				changes: simulatedChanges,
				metaHash,
				admin: address,
				signTransaction,
			})

			await saveAmendmentMetaApi(Number(projectId), Number(amendmentId), {
				title:
					title.trim() ||
					`Adenda #${amendmentId.toString()} · v${project.version.toString()}→v${nextVersion.toString()}`,
				rationale: amendRationale,
				createdAt: new Date().toISOString(),
			})

			await Promise.all([
				queryClient.invalidateQueries({
					queryKey: dashboardQueryKey(projectId),
				}),
				queryClient.invalidateQueries({
					queryKey: amendmentQueryKey(projectId, amendmentId),
				}),
				queryClient.invalidateQueries({
					queryKey: projectMetaQueryKey(projectId),
				}),
			])

			addNotification(
				`Adenda #${amendmentId.toString()} creada en cadena. Lista para firmas y fondeo CAP-84.`,
				"success",
				{ txHash },
			)
			onCreated(amendmentId)
		} catch (err) {
			const parsed = parseAdendaError(err)
			setSimError(parsed)
			addNotification(parsed.message, "error")
		} finally {
			setIsSubmitting(false)
		}
	}

	return (
		<div
			className={styles.modalOverlay}
			role="dialog"
			aria-modal="true"
			aria-labelledby="amendment-wizard-title"
			onClick={(e) => {
				if (e.target === e.currentTarget && !isSubmitting && !isSimulating) {
					onClose()
				}
			}}
		>
			<div className={styles.modalCard}>
				<div className={styles.modalHeader}>
					<div>
						<h2 id="amendment-wizard-title" className={styles.modalTitle}>
							Nueva Adenda · Proyecto #{projectId.toString()} (v
							{project.version.toString()})
						</h2>
						<p className={styles.modalSubtitle}>
							Propón cambios al grafo de entregables y simula el impacto on-chain
							antes de publicar.
						</p>
					</div>
					<button
						type="button"
						className={styles.closeBtn}
						onClick={onClose}
						disabled={isSubmitting || isSimulating}
						aria-label="Cerrar"
					>
						×
					</button>
				</div>

				<div className={styles.modalBody}>
					{hasAndesNodes && (
						<div className={styles.presetBanner}>
							<span className={styles.presetText}>
								<strong>Demo AndesTech:</strong> +$1,000 Datos, +$600 Diseño UI,
								+$400 Auditoría y +14 días (+$2,000 total; Redacción sin cambios).
							</span>
							<button
								type="button"
								className={styles.btnPreset}
								onClick={handleApplyAndesPreset}
								disabled={isSimulating || isSubmitting}
							>
								Cargar Adenda v2 AndesTech (Reportes PDF)
							</button>
						</div>
					)}

					<div className={styles.sectionBlock}>
						<h3 className={styles.sectionTitle}>Contexto de la Adenda (off-chain)</h3>
						<div className={styles.fieldGrid}>
							<label className={styles.field}>
								<span className={styles.fieldLabel}>Título</span>
								<input
									type="text"
									value={title}
									onChange={(e) => setTitle(e.target.value)}
									placeholder="Ej. Adenda v2 — Reportes PDF"
									disabled={isSubmitting}
								/>
							</label>
						</div>
						<label className={styles.field}>
							<span className={styles.fieldLabel}>Justificación / Rationale</span>
							<textarea
								className={styles.textarea}
								value={rationale}
								onChange={(e) => setRationale(e.target.value)}
								placeholder="Describe el motivo del cambio de alcance, presupuesto o fechas..."
								disabled={isSubmitting}
							/>
						</label>
					</div>

					<div className={styles.sectionBlock}>
						<div className={styles.sectionHeader}>
							<div>
								<h3 className={styles.sectionTitle}>
									Modificar entregables existentes
								</h3>
								<p className={styles.sectionHint}>
									Solo nodos no liberados ni cancelados pueden modificarse.
								</p>
							</div>
						</div>

						{editableNodes.length === 0 ? (
							<p className={styles.sectionHint}>
								No hay entregables modificables en este proyecto.
							</p>
						) : (
							<div className={styles.nodeList}>
								{editableNodes.map((node) => {
									const key = node.id.toString()
									const draft = existingDrafts[key]
									if (!draft) return null
									const otherNodes = dashboard.nodes.filter(
										(other) => other.id !== node.id,
									)

									return (
										<div
											key={key}
											className={`${styles.nodeItem} ${draft.selected ? styles.nodeItemSelected : ""}`}
										>
											<div className={styles.nodeItemHeader}>
												<label className={styles.nodeCheckboxLabel}>
													<input
														type="checkbox"
														checked={draft.selected}
														onChange={(e) =>
															updateExistingDraft(key, (d) => ({
																...d,
																selected: e.target.checked,
															}))
														}
														disabled={isSubmitting}
													/>
													<span>{getNodeLabel(node.id)}</span>
												</label>
												<div className={styles.nodeMetaSummary}>
													<span>Actual: {formatUsdc(node.amount)}</span>
													<span>Fecha: {formatDeadline(node.deadline)}</span>
													<span>Payee: {shortAddr(node.payee)}</span>
													<span>Estado: {node.status}</span>
												</div>
											</div>

											{draft.selected && (
												<div className={styles.nodeEditorFields}>
													<div className={styles.fieldGrid}>
														<label className={styles.field}>
															<span className={styles.fieldLabel}>
																Nuevo monto (USDC)
															</span>
															<input
																type="text"
																inputMode="decimal"
																value={draft.amountStr}
																onChange={(e) =>
																	updateExistingDraft(key, (d) => ({
																		...d,
																		amountStr: e.target.value,
																	}))
																}
																placeholder="4000"
																disabled={isSubmitting}
															/>
														</label>
														<label className={styles.field}>
															<span className={styles.fieldLabel}>
																Nueva fecha límite (UTC)
															</span>
															<input
																type="date"
																className={styles.dateInput}
																value={draft.deadlineDate}
																onChange={(e) =>
																	updateExistingDraft(key, (d) => ({
																		...d,
																		deadlineDate: e.target.value,
																	}))
																}
																disabled={isSubmitting}
															/>
														</label>
													</div>

													<div className={styles.field}>
														<label className={styles.nodeCheckboxLabel}>
															<input
																type="checkbox"
																checked={draft.editDeps}
																onChange={(e) =>
																	updateExistingDraft(key, (d) => ({
																		...d,
																		editDeps: e.target.checked,
																	}))
																}
																disabled={isSubmitting}
															/>
															<span className={styles.fieldLabel}>
																Sobrescribir dependencias del DAG
															</span>
														</label>

														{draft.editDeps && (
															<div className={styles.depsRow}>
																{otherNodes.length === 0 ? (
																	<span className={styles.sectionHint}>
																		Sin otros nodos disponibles.
																	</span>
																) : (
																	otherNodes.map((other) => {
																		const active = draft.deps.some(
																			(d) => d === other.id,
																		)
																		return (
																			<button
																				key={other.id.toString()}
																				type="button"
																				className={`${styles.depChip} ${active ? styles.depChipActive : ""}`}
																				onClick={() =>
																					toggleExistingDep(key, other.id)
																				}
																				disabled={isSubmitting}
																			>
																				{active ? "✓" : "+"} {getNodeLabel(other.id)}
																			</button>
																		)
																	})
																)}
															</div>
														)}
													</div>
												</div>
											)}
										</div>
									)
								})}
							</div>
						)}
					</div>

					<div className={styles.sectionBlock}>
						<div className={styles.sectionHeader}>
							<div>
								<h3 className={styles.sectionTitle}>
									Agregar nuevos entregables
								</h3>
								<p className={styles.sectionHint}>
									Opcional: incorpora nuevos nodos al proyecto dentro de esta
									misma adenda.
								</p>
							</div>
							<button
								type="button"
								className={styles.btnSecondary}
								onClick={handleAddNewNode}
								disabled={isSubmitting}
							>
								+ Agregar nuevo nodo
							</button>
						</div>

						{newNodes.length > 0 && (
							<div className={styles.nodeList}>
								{newNodes.map((item, idx) => (
									<div
										key={item.key}
										className={`${styles.nodeItem} ${styles.nodeItemSelected}`}
									>
										<div className={styles.nodeItemHeader}>
											<strong>Nuevo entregable #{idx + 1}</strong>
											<button
												type="button"
												className={styles.btnDangerGhost}
												onClick={() => removeNewNode(item.key)}
												disabled={isSubmitting}
											>
												Quitar
											</button>
										</div>
										<div className={styles.nodeEditorFields}>
											<label className={styles.field}>
												<span className={styles.fieldLabel}>
													Proveedor / Payee (dirección Stellar G…)
												</span>
												<input
													type="text"
													value={item.payee}
													onChange={(e) =>
														updateNewNode(item.key, (n) => ({
															...n,
															payee: e.target.value,
														}))
													}
													placeholder="G..."
													disabled={isSubmitting}
												/>
											</label>
											<div className={styles.fieldGrid}>
												<label className={styles.field}>
													<span className={styles.fieldLabel}>Monto (USDC)</span>
													<input
														type="text"
														inputMode="decimal"
														value={item.amountStr}
														onChange={(e) =>
															updateNewNode(item.key, (n) => ({
																...n,
																amountStr: e.target.value,
															}))
														}
														placeholder="1000"
														disabled={isSubmitting}
													/>
												</label>
												<label className={styles.field}>
													<span className={styles.fieldLabel}>
														Fecha límite (UTC)
													</span>
													<input
														type="date"
														className={styles.dateInput}
														value={item.deadlineDate}
														onChange={(e) =>
															updateNewNode(item.key, (n) => ({
																...n,
																deadlineDate: e.target.value,
															}))
														}
														disabled={isSubmitting}
													/>
												</label>
											</div>
											{dashboard.nodes.length > 0 && (
												<div className={styles.field}>
													<span className={styles.fieldLabel}>
														Dependencias (nodos previos)
													</span>
													<div className={styles.depsRow}>
														{dashboard.nodes.map((existing) => {
															const active = item.deps.some(
																(d) => d === existing.id,
															)
															return (
																<button
																	key={existing.id.toString()}
																	type="button"
																	className={`${styles.depChip} ${active ? styles.depChipActive : ""}`}
																	onClick={() =>
																		updateNewNode(item.key, (n) => ({
																			...n,
																			deps: active
																				? n.deps.filter((d) => d !== existing.id)
																				: [...n.deps, existing.id],
																		}))
																	}
																	disabled={isSubmitting}
																>
																	{active ? "✓" : "+"} {getNodeLabel(existing.id)}
																</button>
															)
														})}
													</div>
												</div>
											)}
										</div>
									</div>
								))}
							</div>
						)}
					</div>

					{simError && (
						<div className={styles.errorBox} role="alert">
							{simError.code != null && (
								<span className={styles.errorCode}>
									Error del contrato #{simError.code}
								</span>
							)}
							<span>{simError.message}</span>
						</div>
					)}

					{impact && (
						<div className={styles.impactCard}>
							<div className={styles.impactHeader}>
								<h3 className={styles.impactTitle}>
									✅ Impacto simulado on-chain (`preview_impact`)
								</h3>
							</div>

							<div className={styles.impactGrid}>
								<div className={styles.impactStat}>
									<div className={styles.impactStatLabel}>Presupuesto</div>
									<div className={styles.impactStatValue}>
										{formatUsdc(impact.budget_before, { compact: true })} →{" "}
										{formatUsdc(impact.budget_after, { compact: true })}
									</div>
								</div>

								<div className={styles.impactStat}>
									<div className={styles.impactStatLabel}>Delta neto</div>
									<div className={styles.impactStatValue}>
										<span
											className={
												impact.delta >= 0n
													? styles.deltaPositive
													: styles.deltaNegative
											}
										>
											{impact.delta >= 0n ? "+" : ""}
											{formatUsdc(impact.delta)}
										</span>
									</div>
								</div>

								<div className={styles.impactStat}>
									<div className={styles.impactStatLabel}>
										Fondeo adicional requerido
									</div>
									<div className={styles.impactStatValue}>
										{formatUsdc(impact.required_funding)}
									</div>
								</div>

								<div className={styles.impactStat}>
									<div className={styles.impactStatLabel}>
										Fecha máxima del proyecto
									</div>
									<div className={styles.impactStatValue}>
										{formatDeadline(impact.max_deadline_before)} →{" "}
										{formatDeadline(impact.max_deadline_after)}
									</div>
								</div>
							</div>

							<div>
								<div className={styles.impactStatLabel}>
									Nodos afectados ({impact.affected.length})
								</div>
								<div className={styles.affectedChips}>
									{impact.affected.map((nid) => (
										<span key={nid.toString()} className={styles.affectedChip}>
											{getNodeLabel(nid)}
										</span>
									))}
								</div>
							</div>
						</div>
					)}
				</div>

				<div className={styles.modalFooter}>
					<button
						type="button"
						className={styles.btnSecondary}
						onClick={onClose}
						disabled={isSubmitting || isSimulating}
					>
						Cancelar
					</button>

					<div className={styles.btnRow}>
						<button
							type="button"
							className={styles.btnSecondary}
							onClick={() => void handleSimulate()}
							disabled={isSimulating || isSubmitting}
						>
							{isSimulating
								? "Simulando…"
								: "Simular impacto (preview_impact)"}
						</button>

						<button
							type="button"
							className={styles.btnPrimary}
							onClick={() => void handleCreate()}
							disabled={!impact || isSubmitting || isSimulating || !address}
							title={
								!impact
									? "Debes simular el impacto antes de crear la adenda"
									: !address
										? "Conecta tu wallet de Admin"
										: undefined
							}
						>
							{isSubmitting ? "Creando Adenda…" : "Crear Adenda"}
						</button>
					</div>
				</div>
			</div>
		</div>
	)
}
