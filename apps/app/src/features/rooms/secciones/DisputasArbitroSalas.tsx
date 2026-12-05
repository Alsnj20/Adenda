import { Link } from "react-router-dom"
import { botonPrimario, botonSecundario, panel } from "../../../styles/controles"
import { IndicadoresProyectos } from "../../proyectos/ResumenProyectos"
import {
	claseInsigniaEstado,
	etiquetaEstadoSala,
	formatoMontoAsset,
} from "../proyecto/modeloProyectoSala"
import { useSalasRol } from "../rol/useRolEfectivo"
import { ActionMessage } from "../room-ui"
import { CabeceraSeccion, SinProyectos } from "./PanelSeccion"

export function DisputasArbitroSalas({ userId }: { userId: string }) {
	const { proyectos, salas, cargando, error } = useSalasRol(userId)

	const disputasAbiertas = salas.flatMap((sala) =>
		sala.deliverables
			.filter((d) => d.status.toLowerCase() === "disputed")
			.map((entregable) => ({ sala, entregable })),
	)

	const resueltas = salas.flatMap((sala) =>
		sala.deliverables
			.filter(
				(d) =>
					d.status.toLowerCase() !== "disputed" &&
					(d.disputes ?? []).some((log) => log.action === "resolve"),
			)
			.map((entregable) => ({ sala, entregable })),
	)

	return (
		<div className="grid gap-6">
			<CabeceraSeccion
				titulo="Disputas"
				descripcion="Entregables en disputa esperando tu resolución arbitral y casos ya cerrados."
			/>

			<IndicadoresProyectos
				etiqueta="Resumen arbitral"
				indicadores={[
					{
						titulo: "Disputas abiertas",
						valor: disputasAbiertas.length,
						detalle: "Requieren tu decisión",
					},
					{
						titulo: "Resueltas",
						valor: resueltas.length,
						detalle: "Con resolución registrada",
					},
					{
						titulo: "Salas asignadas",
						valor: salas.length,
						detalle: "Proyectos donde arbitras",
					},
				]}
			/>

			<ActionMessage error={error} />

			{proyectos.length === 0 ? (
				<SinProyectos descripcion="Cuando te unas a un proyecto como árbitro, cualquier disputa abierta aparecerá aquí." />
			) : (
				<section className={`${panel} grid gap-4`}>
					<h2 className="m-0 font-marca text-lg font-normal text-texto">
						Casos abiertos
					</h2>
					{cargando && disputasAbiertas.length === 0 ? (
						<p role="status" className="m-0 text-sm text-texto-secundario">
							Consultando disputas…
						</p>
					) : disputasAbiertas.length === 0 ? (
						<p className="m-0 text-sm text-texto-secundario">
							No hay disputas abiertas en este momento.
						</p>
					) : (
						<ul className="m-0 grid list-none divide-y divide-borde/60 p-0">
							{disputasAbiertas.map(({ sala, entregable }) => {
								const ultimaNota =
									entregable.disputes?.[entregable.disputes.length - 1]?.note
								const monto = entregable.amount
									? BigInt(entregable.amount)
									: null
								return (
									<li
										key={`${sala.projectId}-${entregable.id}`}
										className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
									>
										<div className="grid min-w-0 gap-1">
											<div className="flex flex-wrap items-center gap-2">
												<span className="font-etiqueta text-xs text-texto-secundario">
													#{entregable.id}
												</span>
												<strong className="font-medium text-texto">
													{entregable.title}
												</strong>
												<span
													className={`rounded-control px-2 py-0.5 text-xs ${claseInsigniaEstado(entregable.status)}`}
												>
													{etiquetaEstadoSala(entregable.status)}
												</span>
											</div>
											<span className="text-xs text-texto-secundario">
												{sala.name}
												{monto !== null &&
													` · ${formatoMontoAsset(monto, true)}`}
											</span>
											{ultimaNota && (
												<p className="m-0 text-xs text-riesgo-texto">
													Motivo: {ultimaNota}
												</p>
											)}
										</div>
										<Link
											to={`/rooms/${sala.projectId}`}
											className={botonPrimario}
										>
											Resolver en sala →
										</Link>
									</li>
								)
							})}
						</ul>
					)}

					{resueltas.length > 0 && (
						<div className="grid gap-3 border-0 border-t border-solid border-borde/60 pt-4">
							<h3 className="m-0 font-marca text-base font-normal text-texto">
								Resueltas recientemente
							</h3>
							<ul className="m-0 grid list-none gap-2 p-0">
								{resueltas.map(({ sala, entregable }) => (
									<li
										key={`res-${sala.projectId}-${entregable.id}`}
										className="flex flex-wrap items-center justify-between gap-2 text-sm"
									>
										<span className="text-texto">
											#{entregable.id} · {entregable.title} ·{" "}
											<span className="text-texto-secundario">{sala.name}</span>
										</span>
										<Link
											to={`/rooms/${sala.projectId}`}
											className={botonSecundario}
										>
											Ver sala
										</Link>
									</li>
								))}
							</ul>
						</div>
					)}
				</section>
			)}
		</div>
	)
}
