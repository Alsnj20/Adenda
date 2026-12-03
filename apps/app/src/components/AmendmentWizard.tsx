import { type FC } from "react"
import { BloqueNodosExistentes } from "../features/adendas/BloqueNodosExistentes"
import { BloqueNuevosNodos } from "../features/adendas/BloqueNuevosNodos"
import { ResumenImpactoAdenda } from "../features/adendas/ResumenImpactoAdenda"
import { useAsistenteAdenda } from "../features/adendas/useAsistenteAdenda"
import { type Project, type ProjectDashboard } from "../lib/adenda-client"
import { botonPrimario, botonSecundario, campo } from "../styles/controles"

export interface AmendmentWizardProps {
	projectId: bigint
	project: Project
	dashboard: ProjectDashboard
	isOpen: boolean
	onClose: () => void
	onCreated: (amendmentId: bigint) => void
}

export const AmendmentWizard: FC<AmendmentWizardProps> = (props) => {
	const w = useAsistenteAdenda(props)

	if (!props.isOpen) return null

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-navegacion/60 p-3 sm:p-4"
			role="dialog"
			aria-modal="true"
			aria-labelledby="amendment-wizard-title"
			onClick={(e) => {
				if (
					e.target === e.currentTarget &&
					!w.isSubmitting &&
					!w.isSimulating
				) {
					props.onClose()
				}
			}}
		>
			<div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-panel border border-borde bg-superficie text-texto shadow-xl">
				<div className="flex items-start justify-between gap-3 border-b border-borde p-4 md:p-5">
					<div>
						<h2
							id="amendment-wizard-title"
							className="m-0 font-marca text-xl font-bold text-texto"
						>
							Nueva adenda · Proyecto #{props.projectId.toString()} (v
							{props.project.version.toString()})
						</h2>
						<p className="mt-1 mb-0 text-sm text-texto-secundario">
							Propón cambios al grafo de entregables y simula el impacto
							on-chain antes de publicar.
						</p>
					</div>
					<button
						type="button"
						className={`${botonSecundario} min-w-11 cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
						onClick={props.onClose}
						disabled={w.isSubmitting || w.isSimulating}
						aria-label="Cerrar"
					>
						✕
					</button>
				</div>

				<div className="grid flex-1 gap-5 overflow-y-auto p-4 md:p-5">
					{w.hasAndesNodes && (
						<div className="flex flex-col gap-3 rounded-panel border-s-4 border-accion bg-panel p-4 text-texto-inverso sm:flex-row sm:items-center sm:justify-between">
							<span className="text-xs leading-relaxed text-texto-inverso-suave">
								<strong className="text-texto-inverso">Demo AndesTech:</strong>{" "}
								+$1,000 Datos, +$600 Diseño UI, +$400 Auditoría y +14 días
								(+$2,000 total; Redacción sin cambios).
							</span>
							<button
								type="button"
								className={`${botonPrimario} shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
								onClick={w.handleApplyAndesPreset}
								disabled={w.isSimulating || w.isSubmitting}
							>
								Cargar Adenda v2 AndesTech
							</button>
						</div>
					)}

					<div className="grid gap-3">
						<h3 className="m-0 font-marca text-base font-bold text-texto">
							Contexto de la adenda (off-chain)
						</h3>
						<label className="flex flex-col gap-1">
							<span className="text-xs font-semibold text-texto">Título</span>
							<input
								type="text"
								className={`${campo} w-full`}
								value={w.title}
								onChange={(e) => w.setTitle(e.target.value)}
								placeholder="Ej. Adenda v2 — Reportes PDF"
								disabled={w.isSubmitting}
							/>
						</label>
						<label className="flex flex-col gap-1">
							<span className="text-xs font-semibold text-texto">
								Justificación / Rationale
							</span>
							<textarea
								rows={2}
								className={`${campo} min-h-[76px] w-full resize-y`}
								value={w.rationale}
								onChange={(e) => w.setRationale(e.target.value)}
								placeholder="Describe el motivo del cambio de alcance, presupuesto o fechas..."
								disabled={w.isSubmitting}
							/>
						</label>
					</div>

					<BloqueNodosExistentes
						editableNodes={w.editableNodes}
						allNodes={props.dashboard.nodes}
						existingDrafts={w.existingDrafts}
						isSubmitting={w.isSubmitting}
						getNodeLabel={w.getNodeLabel}
						onUpdateDraft={w.updateExistingDraft}
						onToggleDep={w.toggleExistingDep}
					/>

					<BloqueNuevosNodos
						newNodes={w.newNodes}
						existingNodes={props.dashboard.nodes}
						isSubmitting={w.isSubmitting}
						getNodeLabel={w.getNodeLabel}
						onAddNewNode={w.handleAddNewNode}
						onUpdateNewNode={w.updateNewNode}
						onRemoveNewNode={w.removeNewNode}
					/>

					{w.simError && (
						<div
							className="rounded-panel border border-riesgo-texto/20 bg-riesgo-fondo p-3.5 text-sm text-riesgo-texto"
							role="alert"
						>
							{w.simError.code != null && (
								<span className="me-2 rounded-control bg-superficie px-2 py-0.5 font-etiqueta text-xs font-semibold">
									Error #{w.simError.code}
								</span>
							)}
							<span>{w.simError.message}</span>
						</div>
					)}

					{w.impact && (
						<ResumenImpactoAdenda
							impact={w.impact}
							getNodeLabel={w.getNodeLabel}
						/>
					)}
				</div>

				<div className="flex flex-col-reverse gap-2 border-t border-borde p-4 sm:flex-row sm:items-center sm:justify-between md:p-5">
					<button
						type="button"
						className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
						onClick={props.onClose}
						disabled={w.isSubmitting || w.isSimulating}
					>
						Cancelar
					</button>
					<div className="flex flex-col-reverse gap-2 sm:flex-row">
						<button
							type="button"
							className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
							onClick={() => void w.handleSimulate()}
							disabled={w.isSimulating || w.isSubmitting}
						>
							{w.isSimulating ? "Simulando…" : "Simular impacto"}
						</button>
						<button
							type="button"
							className={`${botonPrimario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
							onClick={() => void w.handleCreate()}
							disabled={
								!w.impact || w.isSubmitting || w.isSimulating || !w.address
							}
							title={
								!w.impact
									? "Debes simular el impacto antes de crear la adenda"
									: !w.address
										? "Conecta tu wallet de Admin"
										: undefined
							}
						>
							{w.isSubmitting ? "Creando adenda…" : "Crear adenda"}
						</button>
					</div>
				</div>
			</div>
		</div>
	)
}
