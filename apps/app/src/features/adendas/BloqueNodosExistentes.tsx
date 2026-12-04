import type { NodeView } from "../../lib/adenda-client"
import { formatDeadline, formatUsdc, shortAddr } from "../../lib/adenda-format"
import { campo } from "../../styles/controles"
import type { ExistingNodeDraft } from "./useAsistenteAdenda"

interface Props {
	editableNodes: readonly NodeView[]
	allNodes: readonly NodeView[]
	existingDrafts: Record<string, ExistingNodeDraft>
	isSubmitting: boolean
	getNodeLabel: (nid: bigint) => string
	onUpdateDraft: (
		key: string,
		updater: (prev: ExistingNodeDraft) => ExistingNodeDraft,
	) => void
	onToggleDep: (key: string, depId: bigint) => void
}

export function BloqueNodosExistentes({
	editableNodes,
	allNodes,
	existingDrafts,
	isSubmitting,
	getNodeLabel,
	onUpdateDraft,
	onToggleDep,
}: Props) {
	return (
		<div className="grid gap-3">
			<div>
				<h3 className="m-0 font-marca text-base font-bold text-texto">
					Modificar entregables existentes
				</h3>
				<p className="mt-0.5 mb-0 text-xs text-texto-secundario">
					Solo nodos no liberados ni cancelados pueden modificarse.
				</p>
			</div>

			{editableNodes.length === 0 ? (
				<p className="m-0 text-sm text-texto-secundario">
					No hay entregables modificables en este proyecto.
				</p>
			) : (
				<div className="grid gap-2.5">
					{editableNodes.map((node) => {
						const key = node.id.toString()
						const draft = existingDrafts[key]
						if (!draft) return null
						const otherNodes = allNodes.filter((other) => other.id !== node.id)

						return (
							<div
								key={key}
								className={`grid gap-3 rounded-panel border p-3.5 ${
									draft.selected
										? "border-foco bg-fondo ring-1 ring-foco"
										: "border-borde bg-superficie"
								}`}
							>
								<div className="flex flex-wrap items-center justify-between gap-2">
									<label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-texto">
										<input
											type="checkbox"
											className="size-4 accent-foco"
											checked={draft.selected}
											onChange={(e) =>
												onUpdateDraft(key, (d) => ({
													...d,
													selected: e.target.checked,
												}))
											}
											disabled={isSubmitting}
										/>
										<span>{getNodeLabel(node.id)}</span>
									</label>
									<div className="flex flex-wrap gap-2 text-xs text-texto-secundario tabular-nums">
										<span>Actual: {formatUsdc(node.amount)}</span>
										<span>· {formatDeadline(node.deadline)}</span>
										<span>· {shortAddr(node.payee)}</span>
										<span>· {node.status}</span>
									</div>
								</div>

								{draft.selected && (
									<div className="grid gap-3 border-t border-borde pt-3">
										<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
											<label className="flex flex-col gap-1">
												<span className="text-xs font-semibold text-texto">
													Nuevo monto (USDC)
												</span>
												<input
													type="text"
													inputMode="decimal"
													className={`${campo} w-full`}
													value={draft.amountStr}
													onChange={(e) =>
														onUpdateDraft(key, (d) => ({
															...d,
															amountStr: e.target.value,
														}))
													}
													placeholder="4000"
													disabled={isSubmitting}
												/>
											</label>
											<label className="flex flex-col gap-1">
												<span className="text-xs font-semibold text-texto">
													Nueva fecha límite (UTC)
												</span>
												<input
													type="date"
													className={`${campo} w-full`}
													value={draft.deadlineDate}
													onChange={(e) =>
														onUpdateDraft(key, (d) => ({
															...d,
															deadlineDate: e.target.value,
														}))
													}
													disabled={isSubmitting}
												/>
											</label>
										</div>

										<div className="grid gap-2">
											<label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-texto">
												<input
													type="checkbox"
													className="size-4 accent-foco"
													checked={draft.editDeps}
													onChange={(e) =>
														onUpdateDraft(key, (d) => ({
															...d,
															editDeps: e.target.checked,
														}))
													}
													disabled={isSubmitting}
												/>
												<span>Sobrescribir dependencias del DAG</span>
											</label>

											{draft.editDeps && (
												<div className="flex flex-wrap gap-1.5">
													{otherNodes.length === 0 ? (
														<span className="text-xs text-texto-secundario">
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
																	className={`inline-flex min-h-9 cursor-pointer items-center rounded-control border px-2.5 py-1 text-xs font-semibold ${
																		active
																			? "border-navegacion bg-navegacion text-texto-inverso"
																			: "border-borde bg-superficie text-texto hover:bg-fondo"
																	}`}
																	onClick={() => onToggleDep(key, other.id)}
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
	)
}
