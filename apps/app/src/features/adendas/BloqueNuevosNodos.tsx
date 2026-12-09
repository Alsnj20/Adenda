import type { NodeView } from "../../lib/adenda-client"
import { botonSecundario, campo } from "../../styles/controles"
import type { NewNodeDraft } from "./useAsistenteAdenda"

interface Props {
	newNodes: NewNodeDraft[]
	existingNodes: readonly NodeView[]
	isSubmitting: boolean
	getNodeLabel: (nid: bigint) => string
	onAddNewNode: () => void
	onUpdateNewNode: (
		key: string,
		updater: (prev: NewNodeDraft) => NewNodeDraft,
	) => void
	onRemoveNewNode: (key: string) => void
}

export function BloqueNuevosNodos({
	newNodes,
	existingNodes,
	isSubmitting,
	getNodeLabel,
	onAddNewNode,
	onUpdateNewNode,
	onRemoveNewNode,
}: Props) {
	return (
		<div className="grid gap-3">
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div>
					<h3 className="m-0 font-marca text-base font-bold text-texto">
						Agregar nuevos entregables
					</h3>
					<p className="mt-0.5 mb-0 text-xs text-texto-secundario">
						Opcional: incorpora nuevos nodos al proyecto dentro de esta misma
						adenda.
					</p>
				</div>
				<button
					type="button"
					className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
					onClick={onAddNewNode}
					disabled={isSubmitting}
				>
					+ Agregar nuevo nodo
				</button>
			</div>

			{newNodes.length > 0 && (
				<div className="grid gap-3">
					{newNodes.map((item, idx) => (
						<div
							key={item.key}
							className="grid gap-3 rounded-panel border border-foco bg-fondo p-3.5"
						>
							<div className="flex items-center justify-between gap-2">
								<strong className="font-marca text-sm text-texto">
									Nuevo entregable #{idx + 1}
								</strong>
								<button
									type="button"
									className="inline-flex min-h-9 cursor-pointer items-center rounded-control border border-transparent bg-riesgo-fondo px-2.5 py-1 text-xs font-semibold text-riesgo-texto"
									onClick={() => onRemoveNewNode(item.key)}
									disabled={isSubmitting}
								>
									Quitar
								</button>
							</div>

							<label className="flex flex-col gap-1">
								<span className="text-xs font-semibold text-texto">
									Proveedor / Payee (dirección Stellar G…)
								</span>
								<input
									type="text"
									className={`${campo} w-full font-etiqueta text-xs`}
									value={item.payee}
									onChange={(e) =>
										onUpdateNewNode(item.key, (n) => ({
											...n,
											payee: e.target.value,
										}))
									}
									placeholder="G..."
									autoCorrect="off"
									autoCapitalize="none"
									spellCheck={false}
									disabled={isSubmitting}
								/>
							</label>

							<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
								<label className="flex flex-col gap-1">
									<span className="text-xs font-semibold text-texto">
										Monto (USDC)
									</span>
									<input
										type="text"
										inputMode="decimal"
										className={`${campo} w-full`}
										value={item.amountStr}
										onChange={(e) =>
											onUpdateNewNode(item.key, (n) => ({
												...n,
												amountStr: e.target.value,
											}))
										}
										placeholder="1000"
										disabled={isSubmitting}
									/>
								</label>
								<label className="flex flex-col gap-1">
									<span className="text-xs font-semibold text-texto">
										Fecha límite (UTC)
									</span>
									<input
										type="date"
										className={`${campo} w-full`}
										value={item.deadlineDate}
										onChange={(e) =>
											onUpdateNewNode(item.key, (n) => ({
												...n,
												deadlineDate: e.target.value,
											}))
										}
										disabled={isSubmitting}
									/>
								</label>
							</div>

							{existingNodes.length > 0 && (
								<div className="grid gap-1.5">
									<span className="text-xs font-semibold text-texto">
										Dependencias (nodos previos)
									</span>
									<div className="flex flex-wrap gap-1.5">
										{existingNodes.map((existing) => {
											const active = item.deps.some((d) => d === existing.id)
											return (
												<button
													key={existing.id.toString()}
													type="button"
													className={`inline-flex min-h-9 cursor-pointer items-center rounded-control border px-2.5 py-1 text-xs font-semibold ${
														active
															? "border-navegacion bg-navegacion text-texto-inverso"
															: "border-borde bg-superficie text-texto hover:bg-fondo"
													}`}
													onClick={() =>
														onUpdateNewNode(item.key, (n) => ({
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
					))}
				</div>
			)}
		</div>
	)
}
