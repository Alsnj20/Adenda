import type { FC } from "react"
import { Link, useNavigate } from "react-router-dom"
import { PasoBoveda } from "../features/crear-proyecto/PasoBoveda"
import { PasoEntregables } from "../features/crear-proyecto/PasoEntregables"
import { PasoParametros } from "../features/crear-proyecto/PasoParametros"
import { PasosCreacion } from "../features/crear-proyecto/PasosCreacion"
import { ResumenPrevio } from "../features/crear-proyecto/ResumenPrevio"
import { useCrearProyecto } from "../features/crear-proyecto/useCrearProyecto"
import { botonPrimario, botonSecundario } from "../styles/controles"

const SetupPage: FC = () => {
	const navigate = useNavigate()
	const estado = useCrearProyecto()

	return (
		<div className="grid gap-6 text-texto">
			<header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
				<div>
					<h1 className="m-0 font-marca text-[clamp(2rem,4vw,2.625rem)] leading-tight font-medium">
						Nuevo proyecto
					</h1>
					<p className="mt-2 mb-0 text-[0.9375rem] text-texto-secundario">
						Crea el contrato base en Stellar, define los entregables del DAG y
						obtén la dirección Genesis Bell{" "}
						<code className="rounded-control border border-borde bg-fondo px-1.5 py-0.5 font-etiqueta text-xs text-texto">
							W(pid, 0)
						</code>
						.
					</p>
				</div>
				<div className="flex shrink-0 flex-wrap items-center gap-2">
					{estado.step === 1 && (
						<button
							type="button"
							className={`${botonPrimario} cursor-pointer`}
							onClick={estado.handleLoadAndesTechPreset}
						>
							Cargar plantilla AndesTech
						</button>
					)}
					<Link to="/proyectos" className={botonSecundario}>
						Volver a proyectos
					</Link>
				</div>
			</header>

			<PasosCreacion pasoActual={estado.step} />

			{estado.errorMsg && (
				<div
					className="rounded-panel border border-riesgo-texto/20 bg-riesgo-fondo px-4 py-3 text-sm font-medium text-riesgo-texto"
					role="alert"
				>
					{estado.errorMsg}
				</div>
			)}

			<div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
				{estado.step === 1 && (
					<PasoParametros
						headingRef={estado.stepHeadingRef}
						address={estado.address}
						officialUsdc={estado.officialUsdc}
						projectName={estado.projectName}
						clientName={estado.clientName}
						projectDesc={estado.projectDesc}
						funder={estado.funder}
						arbiter={estado.arbiter}
						payoutMode={estado.payoutMode}
						creatingProject={estado.creatingProject}
						onProjectNameChange={estado.setProjectName}
						onClientNameChange={estado.setClientName}
						onProjectDescChange={estado.setProjectDesc}
						onFunderChange={estado.setFunder}
						onArbiterChange={estado.setArbiter}
						onPayoutModeChange={estado.setPayoutMode}
						onSubmit={estado.handleCreateProject}
					/>
				)}

				{estado.step === 2 && estado.createdProjectId != null && (
					<PasoEntregables
						headingRef={estado.stepHeadingRef}
						createdProjectId={estado.createdProjectId}
						nodeDrafts={estado.nodeDrafts}
						addingNodes={estado.addingNodes}
						progressMsg={estado.progressMsg}
						onAddDraftRow={estado.addDraftRow}
						onRemoveDraftRow={estado.removeDraftRow}
						onUpdateDraft={estado.updateDraft}
						onReplaceDrafts={estado.replaceDrafts}
						onSkip={() => estado.setStep(3)}
						onSubmit={estado.handleAddAllNodes}
					/>
				)}

				{estado.step === 3 && estado.createdProjectId != null && (
					<PasoBoveda
						headingRef={estado.stepHeadingRef}
						createdProjectId={estado.createdProjectId}
						genesisBellAddress={estado.genesisBellAddress}
						onCopyBell={() => void estado.handleCopyBell()}
						onOpenBoard={() =>
							navigate(`/p/${estado.createdProjectId?.toString()}`)
						}
					/>
				)}

				<ResumenPrevio
					address={estado.address}
					projectName={estado.projectName}
					clientName={estado.clientName}
					funder={estado.funder}
					payoutMode={estado.payoutMode}
					nodeDrafts={estado.nodeDrafts}
					createdProjectId={estado.createdProjectId}
				/>
			</div>
		</div>
	)
}

export default SetupPage
