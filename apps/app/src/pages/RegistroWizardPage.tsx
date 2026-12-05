import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { LogoAdenda } from "../components/LogoAdenda"
import { PasoBoveda } from "../features/crear-proyecto/PasoBoveda"
import { PasoEntregables } from "../features/crear-proyecto/PasoEntregables"
import { PasoParametros } from "../features/crear-proyecto/PasoParametros"
import { ResumenPrevio } from "../features/crear-proyecto/ResumenPrevio"
import { useCrearProyecto } from "../features/crear-proyecto/useCrearProyecto"
import { shortAddr } from "../lib/adenda-format"
import { botonPrimario, botonSecundario, panel } from "../styles/controles"

const PASOS_WIZARD = [
	{ id: 1, titulo: "1 Proyecto", resumen: "Nombre y meta listos" },
	{ id: 2, titulo: "2 Nodos", resumen: "Entregables con responsable" },
	{ id: 3, titulo: "3 Fondeo", resumen: "Meta y dirección Bell" },
	{ id: 4, titulo: "4 Revisar", resumen: "Firmar y publicar" },
] as const

export default function RegistroWizardPage() {
	const navigate = useNavigate()
	const estado = useCrearProyecto()
	const [enRevisionFinal, setEnRevisionFinal] = useState(false)

	const pasoVisual: 1 | 2 | 3 | 4 = enRevisionFinal
		? 4
		: estado.step === 1
			? 1
			: estado.step === 2
				? 2
				: 3

	return (
		<div className="flex min-h-dvh flex-col bg-fondo font-app text-texto [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-foco">
			<header className="border-0 border-b border-solid border-borde bg-superficie">
				<div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
					<div className="flex flex-wrap items-center gap-3">
						<Link
							to="/"
							className="inline-flex items-center gap-2 font-marca text-lg font-medium text-texto no-underline"
						>
							<span className="grid size-8 place-items-center bg-navegacion">
								<LogoAdenda className="h-5" />
							</span>
							Adenda
						</Link>
						<span className="text-sm text-texto-secundario">
							Nuevo proyecto · {estado.projectName || "Borrador"}
						</span>
					</div>

					<div className="flex flex-wrap items-center gap-2">
						<span className="rounded-control border border-borde bg-fondo px-2.5 py-1 font-etiqueta text-xs text-texto">
							{estado.address ? shortAddr(estado.address) : "Sin wallet"}
						</span>
						<Link to="/proyectos" className={botonSecundario}>
							Salir
						</Link>
					</div>
				</div>
			</header>

			<div className="border-0 border-b border-solid border-borde bg-superficie">
				<ol className="mx-auto m-0 flex max-w-[1280px] list-none flex-wrap items-center gap-2 px-4 py-3 md:px-8">
					{PASOS_WIZARD.map((item) => {
						const activo = pasoVisual === item.id
						const completo = pasoVisual > item.id
						return (
							<li
								key={item.id}
								className={`rounded-control px-3 py-1.5 font-etiqueta text-xs font-bold ${
									completo
										? "bg-exito-fondo text-exito-texto"
										: activo
											? "bg-accion text-accion-texto"
											: "bg-fondo text-texto-secundario"
								}`}
							>
								{completo ? `✓ ${item.titulo}` : item.titulo}
							</li>
						)
					})}
				</ol>
			</div>

			<main className="mx-auto grid w-full max-w-[1280px] flex-1 grid-cols-1 content-start gap-6 px-4 py-8 md:px-8 lg:grid-cols-[260px_minmax(0,1fr)]">
				<aside className="grid h-fit gap-4 rounded-panel border border-borde bg-superficie-menta p-5">
					<div className="grid gap-1">
						<span className="font-etiqueta text-[11px] font-bold tracking-wider text-texto-secundario uppercase">
							Nuevo proyecto
						</span>
						<h1 className="m-0 font-marca text-xl font-medium">
							De la idea al fondeo
						</h1>
					</div>

					<ol className="m-0 grid list-none gap-3 p-0">
						{PASOS_WIZARD.map((item) => {
							const activo = pasoVisual === item.id
							const completo = pasoVisual > item.id
							return (
								<li
									key={item.id}
									className={`border-0 border-s-2 border-solid pl-3 ${
										completo
											? "border-exito-texto"
											: activo
												? "border-accion"
												: "border-borde"
									}`}
								>
									<div className="text-sm font-semibold">
										{completo ? `OK ${item.titulo}` : item.titulo}
									</div>
									<div className="text-xs text-texto-secundario">
										{item.resumen}
									</div>
								</li>
							)
						})}
					</ol>

					{estado.step === 1 && (
						<button
							type="button"
							className={`${botonSecundario} w-full cursor-pointer`}
							onClick={estado.handleLoadAndesTechPreset}
						>
							Cargar plantilla AndesTech
						</button>
					)}

					<p className="m-0 rounded-control bg-fondo p-3 text-xs leading-relaxed text-texto-secundario">
						Los nodos son entregables con responsable y monto. Cada nodo se
						firma y se paga al cumplirse. Sin ciclos entre ellos.
					</p>
				</aside>

				<section className="grid gap-5">
					{estado.errorMsg && (
						<div
							className="rounded-panel border border-riesgo-texto/20 bg-riesgo-fondo px-4 py-3 text-sm font-medium text-riesgo-texto"
							role="alert"
						>
							{estado.errorMsg}
						</div>
					)}

					<div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
						{pasoVisual === 1 && (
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

						{pasoVisual === 2 && estado.createdProjectId != null && (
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

						{pasoVisual === 3 && estado.createdProjectId != null && (
							<div className="grid gap-4">
								<PasoBoveda
									headingRef={estado.stepHeadingRef}
									createdProjectId={estado.createdProjectId}
									genesisBellAddress={estado.genesisBellAddress}
									onCopyBell={() => void estado.handleCopyBell()}
									onOpenBoard={() => setEnRevisionFinal(true)}
								/>
								<div className="flex justify-end">
									<button
										type="button"
										className={`${botonSecundario} cursor-pointer`}
										onClick={() => setEnRevisionFinal(true)}
									>
										Continuar a revisión →
									</button>
								</div>
							</div>
						)}

						{pasoVisual === 4 && estado.createdProjectId != null && (
							<div className={`${panel} grid gap-4 p-6`}>
								<span className="w-fit rounded-control bg-exito-fondo px-2.5 py-1 font-etiqueta text-xs font-bold text-exito-texto">
									✓ PROYECTO #{estado.createdProjectId.toString()} PUBLICADO
								</span>
								<h2 className="m-0 font-marca text-2xl font-medium">
									Todo listo para operar
								</h2>
								<p className="m-0 text-sm text-texto-secundario">
									Tu contrato base, entregables y dirección de fondeo Bell ya
									están listos. Entra ahora al tablero del proyecto.
								</p>
								<div>
									<button
										type="button"
										className={`${botonPrimario} cursor-pointer`}
										onClick={() =>
											void navigate(`/p/${estado.createdProjectId?.toString()}`)
										}
									>
										Abrir tablero del proyecto →
									</button>
								</div>
							</div>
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
				</section>
			</main>
		</div>
	)
}
