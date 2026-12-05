import { Link } from "react-router-dom"
import { botonPrimario, botonSecundario, panel } from "../../../styles/controles"
import { IndicadoresProyectos } from "../../proyectos/ResumenProyectos"
import { ActionMessage } from "../room-ui"
import { formatoMontoSala, useFinanzasSalas } from "./FinanzasSalas"
import { CabeceraSeccion, SinProyectos } from "./PanelSeccion"
import { estadosProyecto, useProyectosSala } from "./ProyectosSala"

export function DepositosClienteSalas({ userId }: { userId: string }) {
	const consulta = useProyectosSala(userId)
	const proyectos = consulta.data?.projects
	const finanzas = useFinanzasSalas(userId, proyectos)

	return (
		<div className="grid gap-6">
			<CabeceraSeccion
				titulo="Depósitos"
				descripcion="Respaldo comprometido, fondeo asegurado y adendas por fondear en tus proyectos."
			/>

			<IndicadoresProyectos
				etiqueta="Resumen de depósitos"
				indicadores={[
					{
						titulo: "Compromiso total",
						valor: finanzas.tieneTotales
							? formatoMontoSala(finanzas.comprometido)
							: "—",
						detalle: "Presupuesto acordado",
					},
					{
						titulo: "Asegurado en bóveda",
						valor: finanzas.tieneTotales
							? formatoMontoSala(finanzas.asegurado)
							: "—",
						detalle: "Fondos respaldados",
					},
					{
						titulo: "Por fondear",
						valor: finanzas.tieneTotales
							? formatoMontoSala(finanzas.porFondear)
							: "—",
						detalle: "Adendas o saldo pendiente",
					},
				]}
			/>

			<ActionMessage error={consulta.error?.message} />

			{proyectos?.length === 0 ? (
				<SinProyectos descripcion="Cuando te unas a un proyecto como cliente podrás ver aquí el respaldo de cada sala y acceder directo a fondear." />
			) : (
				<section className={`${panel} grid gap-4`}>
					<h2 className="m-0 font-marca text-lg font-normal text-texto">
						Estado de fondeo por proyecto
					</h2>
					{finanzas.pendientes && finanzas.conFondos.length === 0 ? (
						<p role="status" className="m-0 text-sm text-texto-secundario">
							Cargando estado de bóvedas…
						</p>
					) : finanzas.conFondos.length === 0 ? (
						<p className="m-0 text-sm text-texto-secundario">
							Tus proyectos todavía están en borrador. Cuando se activen en
							Stellar aparecerán aquí listos para fondear.
						</p>
					) : (
						<ul className="m-0 grid list-none divide-y divide-borde/60 p-0">
							{finanzas.conFondos.map(
								({ sala, presupuesto, asegurado, pagado }) => {
									const faltante =
										presupuesto > asegurado ? presupuesto - asegurado : 0n
									const pct =
										presupuesto > 0n
											? Math.min(100, Number((asegurado * 100n) / presupuesto))
											: 0
									return (
										<li
											key={sala.projectId}
											className="grid gap-3 py-4 first:pt-0 last:pb-0"
										>
											<div className="flex flex-wrap items-center justify-between gap-2">
												<div className="flex flex-wrap items-center gap-2">
													<Link
														to={`/rooms/${sala.projectId}`}
														className="font-marca text-base font-normal text-texto no-underline hover:underline"
													>
														{sala.name}
													</Link>
													<span className="rounded-control bg-exito-fondo px-2 py-0.5 text-xs text-exito-texto">
														{estadosProyecto[sala.status]}
													</span>
													{sala.pendingAmendment && (
														<span className="rounded-control bg-revision-fondo px-2 py-0.5 text-xs text-revision-texto">
															Adenda #{sala.pendingAmendment.id}
														</span>
													)}
												</div>
												<Link
													to={`/rooms/${sala.projectId}`}
													className={
														faltante > 0n ? botonPrimario : botonSecundario
													}
												>
													{faltante > 0n ? "Fondear en sala →" : "Ver sala →"}
												</Link>
											</div>
											<div className="flex flex-wrap gap-4 font-etiqueta text-xs text-texto-secundario">
												<span>Compromiso: {formatoMontoSala(presupuesto)}</span>
												<span>Asegurado: {formatoMontoSala(asegurado)}</span>
												<span>Pagado: {formatoMontoSala(pagado)}</span>
												{faltante > 0n && (
													<span className="text-revision-texto">
														Falta: {formatoMontoSala(faltante)}
													</span>
												)}
											</div>
											<div className="h-1.5 w-full overflow-hidden bg-fondo-niebla">
												<div
													className="h-full bg-accion transition-all"
													style={{ width: `${pct}%` }}
												/>
											</div>
										</li>
									)
								},
							)}
						</ul>
					)}
				</section>
			)}
		</div>
	)
}
