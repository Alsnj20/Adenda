import { Link } from "react-router-dom"
import { formatBps, formatUsdc } from "../../lib/adenda-format"
import { enlaceAccion, panel } from "../../styles/controles"
import {
	estadoProyecto,
	fechaBreve,
	resumenProyectos,
	rutaAdenda,
} from "./modelo"
import { type ProyectoListado } from "./useProyectos"

interface Props {
	proyectos: ProyectoListado[]
	nombreProyecto: (id: bigint) => string
	ahora: bigint
}

export function ResumenProyectos({ proyectos, nombreProyecto, ahora }: Props) {
	const { presupuesto, asegurado, cobertura, vencimiento } = resumenProyectos(
		proyectos,
		ahora,
	)
	const pendiente = proyectos.find(
		(item) => item.adenda && estadoProyecto(item) !== "cancelado",
	)
	return (
		<>
			{pendiente?.adenda && (
				<section
					className="flex flex-col rounded-panel border-s-4 border-accion bg-panel px-4 py-3 text-texto-inverso md:flex-row md:items-center md:justify-between md:gap-4 [&_p]:m-0"
					aria-label="Adenda pendiente"
				>
					<div>
						<p className="font-etiqueta text-[0.6875rem] text-texto-inverso-suave uppercase">
							Adenda pendiente
						</p>
						<p className="font-marca text-lg font-bold">
							{nombreProyecto(pendiente.id)} · v
							{(pendiente.tablero.version + 1n).toString()} en revisión
						</p>
						<p className="text-sm text-texto-inverso-suave">
							Hay un cambio de alcance por revisar.
						</p>
					</div>
					<Link
						className={`${enlaceAccion} shrink-0 self-start text-accion md:self-center`}
						to={rutaAdenda(pendiente.id, pendiente.adenda.id)}
					>
						Revisar adenda <span aria-hidden="true">→</span>
					</Link>
				</section>
			)}
			<dl
				className="m-0 grid grid-cols-2 gap-3 tabular-nums md:grid-cols-3 md:gap-4 [&_dd]:m-0 [&_dd]:font-marca [&_dd]:text-xl [&_dd]:font-bold [&_dd]:wrap-anywhere [&_dt]:text-sm [&_small]:block [&_small]:font-app [&_small]:text-xs [&_small]:font-normal [&_dt]:text-texto-secundario [&_small]:text-texto-secundario"
				aria-label="Resumen de fondos y plazos"
			>
				<div className={panel}>
					<dt>Total asegurado</dt>
					<dd>
						{formatUsdc(asegurado, { compact: true })}
						<small>
							De {formatUsdc(presupuesto, { compact: true })} comprometidos
						</small>
					</dd>
				</div>
				<div className={panel}>
					<dt>Cobertura total</dt>
					<dd>
						{presupuesto > 0n ? formatBps(cobertura) : "—"}
						<small>Sobre el monto comprometido</small>
					</dd>
				</div>
				<div className={`${panel} col-span-2 md:col-span-1`}>
					<dt>Próximo vencimiento</dt>
					<dd>
						{vencimiento ? fechaBreve(vencimiento.fecha) : "—"}
						<small>
							{vencimiento
								? nombreProyecto(vencimiento.id)
								: "Sin entregas próximas"}
						</small>
					</dd>
				</div>
			</dl>
		</>
	)
}
