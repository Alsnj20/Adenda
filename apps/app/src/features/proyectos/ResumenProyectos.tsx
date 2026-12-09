import { Link } from "react-router-dom"
import { formatBps, formatUsdc } from "../../lib/adenda-format"
import { enlaceAccion } from "../../styles/controles"
import {
	estadoProyecto,
	fechaBreve,
	resumenProyectos,
	rutaAdenda,
} from "./modelo"
import type { ProyectoListado } from "./useProyectos"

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
			<IndicadoresProyectos
				etiqueta="Resumen de fondos y plazos"
				indicadores={[
					{
						titulo: "Total asegurado",
						valor: formatUsdc(asegurado, { compact: true }),
						detalle: `De ${formatUsdc(presupuesto, { compact: true })} comprometidos`,
					},
					{
						titulo: "Cobertura total",
						valor: presupuesto > 0n ? formatBps(cobertura) : "—",
						detalle: "Sobre el monto comprometido",
					},
					{
						titulo: "Próximo vencimiento",
						valor: vencimiento ? fechaBreve(vencimiento.fecha) : "—",
						detalle: vencimiento
							? nombreProyecto(vencimiento.id)
							: "Sin entregas próximas",
					},
				]}
			/>
		</>
	)
}

const tintesKpi = [
	{ fondo: "bg-[#F7FDF8]", punto: "bg-accion" },
	{ fondo: "bg-[#FAF8FF]", punto: "bg-uva" },
	{ fondo: "bg-[#F6FBFF]", punto: "bg-aqua" },
	{ fondo: "bg-[#FFFCF5]", punto: "bg-sol" },
] as const

export function IndicadoresProyectos({
	etiqueta,
	indicadores,
}: {
	etiqueta: string
	indicadores: readonly {
		titulo: string
		valor: string | number
		detalle: string
	}[]
}) {
	return (
		<dl
			aria-label={etiqueta}
			className={`m-0 grid grid-cols-2 gap-4 tabular-nums ${indicadores.length === 4 ? "xl:grid-cols-4" : "md:grid-cols-3"} [&_dd]:m-0 [&_dd]:grid [&_dd]:gap-1 [&_dd]:font-marca [&_dd]:text-[1.75rem] [&_dd]:leading-tight [&_dd]:font-normal [&_dd]:wrap-anywhere [&_dd]:text-texto [&_dt]:flex [&_dt]:items-center [&_dt]:gap-2 [&_dt]:font-etiqueta [&_dt]:text-[11px] [&_dt]:tracking-wider [&_dt]:text-texto-secundario [&_dt]:uppercase [&_small]:font-app [&_small]:text-xs [&_small]:leading-snug [&_small]:font-normal [&_small]:text-texto-secundario`}
		>
			{indicadores.map(({ titulo, valor, detalle }, indice) => {
				const tinte = tintesKpi[indice % tintesKpi.length] ?? tintesKpi[0]
				return (
					<div
						key={titulo}
						className={`grid min-w-0 content-start gap-2 rounded-panel border-0 p-5 sm:p-6 ${tinte.fondo} ${indicadores.length === 3 && indice === 2 ? "col-span-2 md:col-span-1" : ""}`}
					>
						<dt>
							<span
								aria-hidden="true"
								className={`size-1.5 shrink-0 ${tinte.punto}`}
							/>
							{titulo}
						</dt>
						<dd>
							{valor}
							<small>{detalle}</small>
						</dd>
					</div>
				)
			})}
		</dl>
	)
}
