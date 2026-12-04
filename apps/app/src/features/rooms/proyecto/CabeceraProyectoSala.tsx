import { Link } from "react-router-dom"
import { botonPrimario } from "../../../styles/controles"
import { IndicadoresProyectos } from "../../proyectos/ResumenProyectos"
import type { Room } from "../room-api"
import {
	calcularResumenProyectoSala,
	claseInsigniaEstado,
	etiquetaEstadoSala,
	formatoMontoAsset,
	ROLES_SALA,
} from "./modeloProyectoSala"

export type PestanaSala = "hitos" | "tablero" | "dinero" | "adendas" | "alcance"

export function CabeceraProyectoSala({
	room,
	path,
	pestana,
	alCambiarPestana,
	mostrarPestanas,
}: {
	room: Room
	path: string
	pestana: PestanaSala
	alCambiarPestana: (p: PestanaSala) => void
	mostrarPestanas: boolean
}) {
	const resumen = calcularResumenProyectoSala(room)
	const modoPago =
		(room.scope?.scope.payoutMode ?? room.project?.payout_mode) ===
		"AllOrNothing"
			? "Pago al cierre total"
			: "Pago por entregable"

	const pestanas: {
		id: PestanaSala
		etiqueta: string
		subtitulo: string
	}[] = [
		{
			id: "hitos",
			etiqueta: "Entregables y pagos",
			subtitulo: "Filas, respaldo y acciones",
		},
		{
			id: "tablero",
			etiqueta: "Mapa",
			subtitulo: "Quién espera a quién",
		},
		...(room.role !== "provider"
			? [
					{
						id: "dinero" as const,
						etiqueta: "Dinero y Bell",
						subtitulo: "Bóveda y depósitos",
					},
				]
			: []),
		{
			id: "adendas",
			etiqueta: "Cambios al contrato",
			subtitulo: room.pendingAmendment
				? `Adenda #${room.pendingAmendment.id} pendiente`
				: "Aprueba y deposita al fondo",
		},
		{
			id: "alcance",
			etiqueta: "Alcance y equipo",
			subtitulo: "Participantes y wallet",
		},
	]

	return (
		<div className="grid gap-5">
			<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-texto-secundario">
				<div className="flex items-center gap-1.5">
					<Link
						to="/proyectos"
						className="text-texto-secundario no-underline hover:text-texto hover:underline"
					>
						← Proyectos
					</Link>
					<span aria-hidden="true">/</span>
					<span className="text-texto">{room.name}</span>
				</div>
			</div>

			<header className="flex flex-wrap items-center justify-between gap-4">
				<div className="flex min-w-0 flex-wrap items-center gap-3">
					<h1 className="m-0 font-marca text-[clamp(1.5rem,2.8vw,2rem)] leading-tight font-normal wrap-anywhere text-texto">
						{room.name}
					</h1>
					<span
						className={`inline-flex items-center gap-1.5 rounded-control px-2.5 py-1 text-xs font-normal ${claseInsigniaEstado(room.status)}`}
					>
						<span
							aria-hidden="true"
							className="size-1.5 rounded-full bg-current"
						/>
						{etiquetaEstadoSala(room.status)}
					</span>
					<span className="rounded-control bg-info-fondo px-2.5 py-1 text-xs font-normal text-info-texto">
						{ROLES_SALA[room.role] ?? room.role}
					</span>
					{room.chainProjectId && (
						<span className="rounded-control bg-superficie px-2.5 py-1 font-etiqueta text-xs text-texto-secundario">
							#{room.chainProjectId}
						</span>
					)}
					{(room.scope || room.project?.payout_mode) && (
						<span className="text-xs text-texto-secundario">{modoPago}</span>
					)}
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{room.status === "completed" &&
						(room.role === "business" || room.role === "client") && (
							<a
								href={`${path}/report.pdf`}
								className={`${botonPrimario} no-underline`}
							>
								Descargar informe (PDF)
							</a>
						)}
					{mostrarPestanas &&
						room.status === "active" &&
						room.role === "business" && (
							<button
								type="button"
								className={botonPrimario}
								onClick={() => alCambiarPestana("adendas")}
							>
								+ Cambio
							</button>
						)}
				</div>
			</header>

			{mostrarPestanas && (
				<nav
					className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5"
					aria-label="Secciones del proyecto"
				>
					{pestanas.map((item) => {
						const activo = pestana === item.id
						return (
							<button
								key={item.id}
								type="button"
								aria-current={activo ? "page" : undefined}
								onClick={() => alCambiarPestana(item.id)}
								className={`grid cursor-pointer gap-0.5 rounded-control border-0 px-4 py-3 text-left transition-colors ${
									activo
										? "bg-accion text-accion-texto"
										: "bg-transparent text-texto hover:bg-superficie/70"
								}`}
							>
								<span className="font-app text-sm font-normal">
									{item.etiqueta}
								</span>
								<span
									className={`text-xs ${
										activo ? "text-accion-texto/80" : "text-texto-secundario"
									}`}
								>
									{item.subtitulo}
								</span>
							</button>
						)
					})}
				</nav>
			)}

			{!mostrarPestanas &&
				(resumen.presupuesto > 0n || resumen.totalEntregables > 0) && (
					<IndicadoresProyectos
						etiqueta="Indicadores del proyecto"
						indicadores={[
							{
								titulo: "Presupuesto",
								valor:
									resumen.presupuesto > 0n
										? formatoMontoAsset(resumen.presupuesto, true)
										: "—",
								detalle: `${resumen.totalEntregables} entregables`,
							},
							{
								titulo: "Asegurado",
								valor: formatoMontoAsset(resumen.asegurado, true),
								detalle: `Cobertura ${resumen.coberturaPct}%`,
							},
							{
								titulo: "Pagado",
								valor: formatoMontoAsset(resumen.pagado, true),
								detalle: `${resumen.completados} de ${resumen.totalEntregables}`,
							},
						]}
					/>
				)}
		</div>
	)
}
