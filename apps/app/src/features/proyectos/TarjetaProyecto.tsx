import { type ReactNode } from "react"
import { Link } from "react-router-dom"
import { formatBps, formatUsdc, shortAddr } from "../../lib/adenda-format"
import { enlaceAccion, panel } from "../../styles/controles"
import {
	ESTADOS,
	estadoProyecto,
	fechaBreve,
	proximoVencimiento,
	rutaAdenda,
	rutaProyecto,
} from "./modelo"
import { type ProyectoListado } from "./useProyectos"

const coloresEstado = {
	activo: "bg-exito-fondo text-exito-texto",
	revision: "bg-revision-fondo text-revision-texto",
	riesgo: "bg-riesgo-fondo text-riesgo-texto",
	pagado: "bg-exito-fondo text-exito-texto",
	cancelado: "bg-fondo text-texto-secundario",
}

interface Props {
	item: ProyectoListado
	nombre: string
	cliente?: string
	ahora: bigint
}

export function TarjetaProyecto({ item, nombre, cliente, ahora }: Props) {
	const estado = estadoProyecto(item)
	const { tablero, proyecto, id } = item
	const vence = proximoVencimiento(item, ahora)
	const cobertura = Math.min(10_000, Math.max(0, tablero.coverage_bps))
	return (
		<MarcoTarjetaProyecto
			nombre={nombre}
			detalle={`#${id.toString()} · v${tablero.version.toString()} · ${cliente || shortAddr(proyecto.funder)}`}
			estado={ESTADOS[estado]}
			claseEstado={coloresEstado[estado]}
			pie={
				vence && (
					<span className="text-sm text-texto-secundario">
						Vence el {fechaBreve(vence.deadline)}
					</span>
				)
			}
			acciones={
				<div className="ms-auto flex flex-wrap gap-x-4 text-texto">
					{item.adenda && estado !== "cancelado" && (
						<Link
							className={`${enlaceAccion} text-texto no-underline`}
							to={rutaAdenda(id, item.adenda.id)}
						>
							Ver adenda
						</Link>
					)}
					<Link
						className={`${enlaceAccion} text-texto no-underline`}
						to={rutaProyecto(id)}
					>
						Ver proyecto <span aria-hidden="true">→</span>
					</Link>
				</div>
			}
		>
			{estado !== "cancelado" && (
				<>
					<dl className="m-0 grid grid-cols-2 gap-4 text-sm tabular-nums [&_dd]:m-0 [&_dd]:font-marca [&_dd]:text-lg [&_dd]:font-bold [&_dd]:wrap-anywhere [&_dt]:text-texto-secundario">
						<div>
							<dt>Comprometido</dt>
							<dd>{formatUsdc(tablero.budget, { compact: true })}</dd>
						</div>
						<div>
							<dt>Asegurado</dt>
							<dd>{formatUsdc(tablero.funded, { compact: true })}</dd>
						</div>
					</dl>
					{tablero.budget > 0n && (
						<div>
							<div className="flex items-center justify-between gap-3 text-sm">
								<span>Cobertura</span>
								<strong>{formatBps(cobertura)}</strong>
							</div>
							<progress
								className="mt-2 block h-1.5 w-full overflow-hidden rounded-none border-0 bg-progreso-fondo text-progreso [&::-moz-progress-bar]:bg-progreso [&::-webkit-progress-bar]:bg-progreso-fondo [&::-webkit-progress-value]:bg-progreso"
								value={cobertura}
								max={10_000}
								aria-label={`Cobertura de ${nombre}`}
							/>
						</div>
					)}
				</>
			)}
		</MarcoTarjetaProyecto>
	)
}

export function MarcoTarjetaProyecto({
	nombre,
	detalle,
	estado,
	claseEstado,
	insignia,
	pie,
	acciones,
	children,
}: {
	nombre: string
	detalle?: string
	estado: string
	claseEstado: string
	insignia?: ReactNode
	pie?: ReactNode
	acciones: ReactNode
	children?: ReactNode
}) {
	return (
		<article className={`${panel} flex h-full min-w-0 flex-col gap-4`}>
			<header className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					<h3 className="m-0 font-marca text-lg font-bold wrap-anywhere">
						{nombre}
					</h3>
					{detalle && (
						<p className="m-0 text-sm text-texto-secundario">{detalle}</p>
					)}
				</div>
				<div className="flex flex-wrap items-center gap-1.5">
					{insignia}
					<span
						className={`rounded-control px-2 py-1 text-xs font-semibold ${claseEstado}`}
					>
						{estado}
					</span>
				</div>
			</header>
			{children}
			<footer className="mt-auto flex flex-wrap items-center justify-between gap-1 border-t border-borde">
				{pie}
				{acciones}
			</footer>
		</article>
	)
}
