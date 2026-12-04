import { type ReactNode } from "react"
import { Link } from "react-router-dom"
import { botonSecundario, campo, panel } from "../../../styles/controles"
import { type RoomSummary } from "../room-api"

export function CabeceraSeccion({
	titulo,
	descripcion,
	accion,
}: {
	titulo: string
	descripcion: string
	accion?: ReactNode
}) {
	return (
		<header className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
			<div className="grid gap-1.5">
				<h1 className="m-0 font-marca text-[clamp(1.65rem,3vw,2rem)] leading-tight font-normal tracking-tight">
					{titulo}
				</h1>
				<p className="m-0 text-sm leading-relaxed text-texto-secundario">
					{descripcion}
				</p>
			</div>
			{accion && <div className="min-w-0">{accion}</div>}
		</header>
	)
}

export function SinProyectos({ descripcion }: { descripcion: string }) {
	return (
		<section className={`${panel} grid gap-3`}>
			<h2 className="m-0 font-marca text-xl font-normal">
				Aún no tienes proyectos
			</h2>
			<p className="m-0 max-w-prose text-sm text-texto-secundario">
				{descripcion}
			</p>
			<Link to="/proyectos" className={`${botonSecundario} w-fit`}>
				Ir a proyectos <span aria-hidden="true">→</span>
			</Link>
		</section>
	)
}

export function SeleccionarProyecto({
	proyectos,
	proyecto,
	alCambiar,
}: {
	proyectos: RoomSummary[]
	proyecto: RoomSummary
	alCambiar: (id: string) => void
}) {
	return (
		<label className="grid max-w-md gap-1.5 text-sm font-medium">
			Proyecto
			<select
				className={campo}
				value={proyecto.project_id}
				onChange={(evento) => alCambiar(evento.target.value)}
			>
				{proyectos.map((item) => (
					<option key={item.project_id} value={item.project_id}>
						{item.name}
					</option>
				))}
			</select>
		</label>
	)
}
