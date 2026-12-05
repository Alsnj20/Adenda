import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Link } from "react-router-dom"
import { shortAddr } from "../../../lib/adenda-format"
import { enlaceAccion, panel } from "../../../styles/controles"
import { IndicadoresProyectos } from "../../proyectos/ResumenProyectos"
import { type BellState, roomApi } from "../room-api"
import { ActionMessage } from "../room-ui"
import { formatoMontoSala, useFinanzasSalas } from "./FinanzasSalas"
import {
	CabeceraSeccion,
	SeleccionarProyecto,
	SinProyectos,
} from "./PanelSeccion"
import { estadosProyecto, useProyectosSala } from "./ProyectosSala"

const estadosDeposito: Record<string, string> = {
	detected: "Detectado",
	pending: "Pendiente",
	ready: "Listo para acreditar",
	review: "En revisión",
	claimed: "Acreditado",
	refunded: "Devuelto",
}

export function TesoreriaSalas({ userId }: { userId: string }) {
	const consulta = useProyectosSala(userId)
	const [seleccion, setSeleccion] = useState("")
	const proyectos = consulta.data?.projects
	const finanzas = useFinanzasSalas(userId, proyectos)
	const disponibles =
		proyectos?.filter(
			(proyecto) =>
				proyecto.chain_project_id &&
				(proyecto.role === "business" || proyecto.role === "client"),
		) ?? []
	const proyecto =
		disponibles.find((item) => item.project_id === seleccion) ?? disponibles[0]
	const proyectoId = proyecto?.project_id
	const bell = useQuery({
		queryKey: ["tesoreria-sala", userId, proyectoId],
		queryFn: () =>
			roomApi<BellState>(
				`/api/rooms/${encodeURIComponent(proyectoId ?? "")}/bell`,
			),
		enabled: Boolean(proyectoId),
		refetchInterval: 6000,
	})
	const depositos = bell.data?.deposits

	return (
		<div className="grid gap-6">
			<CabeceraSeccion
				titulo="Tesorería"
				descripcion="Todo tu dinero, todos los proyectos. Aquí miras; en cada proyecto actúas."
			/>

			<IndicadoresProyectos
				etiqueta="Resumen global de tesorería"
				indicadores={[
					{
						titulo: "Asegurado",
						valor: finanzas.tieneTotales
							? formatoMontoSala(finanzas.asegurado)
							: "—",
						detalle: "Fondos en bóveda",
					},
					{
						titulo: "Pagado",
						valor: finanzas.tieneTotales
							? formatoMontoSala(finanzas.pagado)
							: "—",
						detalle: "Pagos liberados",
					},
					{
						titulo: "Pendiente de fondear",
						valor: finanzas.tieneTotales
							? formatoMontoSala(finanzas.porFondear)
							: "—",
						detalle: "En adendas activas",
					},
				]}
			/>

			<ActionMessage error={consulta.error?.message} />

			{proyectos?.length === 0 && (
				<SinProyectos descripcion="Crea un proyecto o acepta una invitación. Cuando haya un proyecto activo en Testnet, la empresa y el cliente podrán consultar sus depósitos aquí." />
			)}

			{Boolean(proyectos?.length) && !proyecto && (
				<p className={`${panel} m-0 text-sm text-texto-secundario`}>
					Puedes consultar depósitos de proyectos activados en Stellar en los
					que participes como empresa o cliente.
				</p>
			)}

			{proyecto && (
				<div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
					<section className={`${panel} grid gap-5`}>
						<h2 className="m-0 font-marca text-lg font-normal text-texto">
							Por proyecto
						</h2>
						{!finanzas.pendientes && finanzas.conFondos.length === 0 && (
							<p className="m-0 text-sm text-texto-secundario">
								Todavía no hay información de fondos disponible.
							</p>
						)}
						<div className="grid divide-y divide-borde/60">
							{finanzas.conFondos.map(
								({ sala, presupuesto, asegurado, pagado }) => {
									const max = presupuesto > 0n ? presupuesto : 1n
									const pctAseg = Math.min(
										100,
										Number((asegurado * 100n) / max),
									)
									const pctPag = Math.min(100, Number((pagado * 100n) / max))
									return (
										<article
											key={sala.projectId}
											className="grid gap-3 py-4 first:pt-0 last:pb-0"
										>
											<div className="flex flex-wrap items-center gap-2.5">
												<Link
													to={`/rooms/${sala.projectId}`}
													className="font-marca text-base font-normal wrap-anywhere text-texto no-underline hover:underline"
												>
													{sala.name}
												</Link>
												<span className="rounded-control bg-exito-fondo px-2 py-0.5 text-xs text-exito-texto">
													{estadosProyecto[sala.status]}
												</span>
												<Link
													to={`/rooms/${sala.projectId}`}
													className="ms-auto text-xs text-texto-secundario no-underline hover:text-texto"
												>
													Ir a Dinero →
												</Link>
											</div>
											<p className="m-0 text-xs text-texto-secundario">
												Compromiso {formatoMontoSala(presupuesto)} · Asegurado{" "}
												{formatoMontoSala(asegurado)} · Pagado{" "}
												{formatoMontoSala(pagado)}
											</p>
											<div className="grid gap-1.5 font-etiqueta text-[11px] text-texto-secundario">
												<div className="grid grid-cols-[84px_minmax(0,1fr)_auto] items-center gap-3">
													<span>COMPROMISO</span>
													<div className="h-1.5 bg-fondo-niebla">
														<div className="h-full w-full bg-navegacion" />
													</div>
													<span className="text-texto">
														{formatoMontoSala(presupuesto)}
													</span>
												</div>
												<div className="grid grid-cols-[84px_minmax(0,1fr)_auto] items-center gap-3">
													<span>ASEGURADO</span>
													<div className="h-1.5 bg-fondo-niebla">
														<div
															className="h-full bg-accion"
															style={{ width: `${pctAseg}%` }}
														/>
													</div>
													<span className="text-texto">
														{formatoMontoSala(asegurado)}
													</span>
												</div>
												<div className="grid grid-cols-[84px_minmax(0,1fr)_auto] items-center gap-3">
													<span>PAGADO</span>
													<div className="h-1.5 bg-fondo-niebla">
														<div
															className="h-full bg-violeta"
															style={{ width: `${pctPag}%` }}
														/>
													</div>
													<span className="text-texto">
														{formatoMontoSala(pagado)}
													</span>
												</div>
											</div>
										</article>
									)
								},
							)}
						</div>
					</section>

					<section
						aria-labelledby="movimientos-titulo"
						className={`${panel} grid min-w-0 gap-4`}
					>
						<div className="flex flex-wrap items-end justify-between gap-3">
							<SeleccionarProyecto
								proyectos={disponibles}
								proyecto={proyecto}
								alCambiar={setSeleccion}
							/>
							<Link
								className={`${enlaceAccion} text-texto-secundario`}
								to={`/rooms/${proyecto.project_id}`}
							>
								Abrir proyecto <span aria-hidden="true">→</span>
							</Link>
						</div>
						<h2
							id="movimientos-titulo"
							className="m-0 font-marca text-lg font-normal text-texto"
						>
							Movimientos Bell
						</h2>
						<ActionMessage error={bell.error?.message} />
						{bell.isPending && (
							<p role="status" className="m-0 text-sm text-texto-secundario">
								Consultando depósitos…
							</p>
						)}
						{bell.data && !bell.data.inSync && (
							<p
								role="status"
								className="m-0 rounded-control bg-revision-fondo p-3 text-sm text-revision-texto"
							>
								El índice de Stellar está sincronizando. Pueden faltar
								movimientos recientes.
							</p>
						)}
						{depositos?.length === 0 && (
							<p className="m-0 text-sm text-texto-secundario">
								Todavía no hay depósitos registrados.
							</p>
						)}
						{Boolean(depositos?.length) && (
							<ul className="m-0 grid list-none gap-2.5 p-0">
								{depositos?.map((deposito) => {
									const acreditado = deposito.status === "claimed"
									return (
										<li
											key={deposito.eventId}
											className="flex flex-wrap items-center gap-2.5 text-sm"
										>
											<span
												aria-hidden="true"
												className={`size-2 shrink-0 ${acreditado ? "bg-accion" : "bg-violeta"}`}
											/>
											<span className="text-texto">
												Depósito de {shortAddr(deposito.sender)}
											</span>
											<strong className="font-etiqueta text-xs font-normal text-exito-texto">
												+{formatoMontoSala(BigInt(deposito.amountStroops))}
											</strong>
											<span className="ms-auto font-etiqueta text-xs text-texto-secundario">
												{estadosDeposito[deposito.status] ?? deposito.status}
											</span>
										</li>
									)
								})}
							</ul>
						)}
					</section>
				</div>
			)}
		</div>
	)
}
