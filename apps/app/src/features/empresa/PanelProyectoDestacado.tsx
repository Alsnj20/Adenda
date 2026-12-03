import { Link } from "react-router-dom"
import { formatBps } from "../../lib/adenda-format"
import { botonPrimario, botonSecundario, panel } from "../../styles/controles"
import {
	ESTADOS,
	estadoProyecto,
	rutaAdenda,
	rutaProyecto,
} from "../proyectos/modelo"
import { type ProyectoListado } from "../proyectos/useProyectos"

export function PanelProyectoDestacado({
	foco,
	todos,
	nombreProyecto,
	onCambiarFoco,
}: {
	foco: ProyectoListado
	todos: ProyectoListado[]
	nombreProyecto: (pid: bigint) => string
	onCambiarFoco: (pid: string) => void
}) {
	const activos = foco.tablero.nodes.filter((n) => n.status !== "Cancelled")
	const listos = activos.filter(
		(n) => n.status === "Approved" || n.status === "Released",
	).length
	const aprobados = activos.filter((n) => n.status === "Approved").length

	return (
		<section
			className={`${panel} grid gap-4 p-5`}
			aria-labelledby="titulo-foco-proyecto"
		>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<span className="font-etiqueta text-[11px] font-semibold text-texto-secundario uppercase">
						Resumen operativo · Proyecto destacado
					</span>
					<h2
						id="titulo-foco-proyecto"
						className="m-0 mt-0.5 font-marca text-xl font-bold"
					>
						{nombreProyecto(foco.id)}{" "}
						<span className="text-sm font-medium text-texto-secundario">
							· v{foco.proyecto.version.toString()} ·{" "}
							{ESTADOS[estadoProyecto(foco)]}
						</span>
					</h2>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{todos.length > 1 && (
						<select
							aria-label="Cambiar proyecto destacado"
							className="min-h-10 rounded-control border border-borde bg-fondo px-3 py-1.5 text-sm text-texto"
							value={foco.id.toString()}
							onChange={(e) => onCambiarFoco(e.target.value)}
						>
							{todos.map((item) => (
								<option key={item.id.toString()} value={item.id.toString()}>
									{nombreProyecto(item.id)}
								</option>
							))}
						</select>
					)}
					<Link
						to={`/p/${foco.id.toString()}/dinero`}
						className={botonSecundario}
					>
						Dinero
					</Link>
					<Link
						to={`/p/${foco.id.toString()}/hitos`}
						className={botonSecundario}
					>
						Hitos
					</Link>
					<Link to={rutaProyecto(foco.id)} className={botonPrimario}>
						Entrar al tablero →
					</Link>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-3 md:grid-cols-3">
				<div className="rounded-control border border-borde bg-fondo p-3">
					<span className="text-xs text-texto-secundario">
						Cobertura del fondo
					</span>
					<p className="m-0 mt-1 font-marca text-lg font-bold">
						{formatBps(foco.tablero.coverage_bps)}
					</p>
					<div className="mt-2 h-1.5 overflow-hidden rounded-none bg-progreso-fondo">
						<div
							className="h-full bg-progreso"
							style={{
								width: `${Math.min(100, foco.tablero.coverage_bps / 100)}%`,
							}}
						/>
					</div>
				</div>

				<div className="rounded-control border border-borde bg-fondo p-3">
					<span className="text-xs text-texto-secundario">
						Avance por entregable
					</span>
					<p className="m-0 mt-1 font-marca text-lg font-bold">
						{listos} / {activos.length} listos
					</p>
					<div className="mt-2 flex flex-wrap gap-1">
						{activos.map((nodo) => (
							<span
								key={nodo.id.toString()}
								className={`rounded-control px-1.5 py-0.5 font-etiqueta text-[10px] font-bold ${
									nodo.status === "Released" || nodo.status === "Approved"
										? "bg-exito-fondo text-exito-texto"
										: nodo.status === "Disputed" || nodo.status === "Draft"
											? "bg-riesgo-fondo text-riesgo-texto"
											: "bg-revision-fondo text-revision-texto"
								}`}
							>
								E{nodo.id.toString()}
							</span>
						))}
					</div>
				</div>

				<div className="rounded-control border border-borde bg-fondo p-3">
					<span className="text-xs text-texto-secundario">
						Acciones pendientes
					</span>
					<ul className="m-0 mt-1 grid list-none gap-1 p-0 text-xs">
						{foco.adenda ? (
							<li>
								<Link
									to={rutaAdenda(foco.id, foco.adenda.id)}
									className="font-semibold text-texto hover:underline"
								>
									• Adenda #{foco.adenda.id.toString()} (firmas{" "}
									{foco.adenda.signatures.length}/
									{foco.adenda.required_signers.length})
								</Link>
							</li>
						) : (
							<li className="text-texto-secundario">
								• Sin adendas pendientes
							</li>
						)}
						<li>• {aprobados} pagos listos para liberar</li>
					</ul>
				</div>
			</div>
		</section>
	)
}
