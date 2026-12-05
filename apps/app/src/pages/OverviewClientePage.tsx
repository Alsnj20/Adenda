import { useState } from "react"
import { Link } from "react-router-dom"
import { usePerspectiva } from "../features/perspectiva/usePerspectiva"
import { rutaAdenda } from "../features/proyectos/modelo"
import { useProyectos } from "../features/proyectos/useProyectos"
import { useAllProjectsMeta } from "../hooks/useProjectMeta"
import { useWallet } from "../hooks/useWallet"
import { formatBps, formatUsdc } from "../lib/adenda-format"
import { botonPrimario, panel } from "../styles/controles"

export default function OverviewClientePage() {
	const { address } = useWallet()
	const { perfil } = usePerspectiva()
	const { consulta } = useProyectos()
	const { getMeta } = useAllProjectsMeta()
	const [pidElegido, setPidElegido] = useState<string>("")

	const proyectos = consulta.data?.proyectos ?? []
	const propios = address
		? proyectos.filter((item) => item.proyecto.funder === address)
		: []
	const lista = propios.length > 0 ? propios : proyectos
	const activo =
		lista.find((item) => item.id.toString() === pidElegido) ?? lista[0]

	const nombreProyecto = (pid: bigint) =>
		getMeta(pid)?.name || `Proyecto #${pid.toString()}`

	if (!activo) {
		return (
			<div className="grid gap-4 text-texto">
				<h1 className="m-0 font-marca text-3xl font-normal">Resumen</h1>
				<p className={`${panel} m-0 text-sm text-texto-secundario`}>
					{consulta.isLoading
						? "Cargando proyectos…"
						: "No hay proyectos disponibles para supervisar como Cliente."}
				</p>
			</div>
		)
	}

	const nodosActivos = activo.tablero.nodes.filter(
		(n) => n.status !== "Cancelled",
	)
	const listos = nodosActivos.filter(
		(n) => n.status === "Approved" || n.status === "Released",
	).length
	const faltanteAdenda =
		activo.adenda && !activo.adenda.executed
			? activo.adenda.required_funding - activo.adenda.funded_so_far
			: 0n
	const pendienteDeposito = faltanteAdenda > 0n ? faltanteAdenda : 0n
	const avancePct =
		nodosActivos.length > 0
			? Math.round((listos / nodosActivos.length) * 100)
			: 0
	const segmentosActivos = Math.round((avancePct / 100) * 5)

	return (
		<div className="grid gap-6 text-texto">
			<header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
				<div className="grid gap-0.5">
					<h1 className="m-0 font-marca text-3xl font-normal">
						Hola, {perfil.nombre || "Cliente"}
					</h1>
					<p className="m-0 font-etiqueta text-xs text-texto-secundario">
						{nombreProyecto(activo.id)} · v{activo.proyecto.version.toString()}
						{activo.adenda
							? ` · cambio #${activo.adenda.id.toString()} en curso`
							: ""}
					</p>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{lista.length > 1 && (
						<select
							aria-label="Seleccionar proyecto"
							className="min-h-10 border border-borde bg-superficie px-3 py-1.5 text-sm text-texto"
							value={activo.id.toString()}
							onChange={(e) => setPidElegido(e.target.value)}
						>
							{lista.map((item) => (
								<option key={item.id.toString()} value={item.id.toString()}>
									{nombreProyecto(item.id)}
								</option>
							))}
						</select>
					)}
					{activo.adenda && (
						<>
							<span className="inline-flex min-h-10 items-center gap-2 bg-info-fondo px-3 py-2 text-xs text-info-texto">
								<span
									className="size-2 rounded-full bg-violeta"
									aria-hidden="true"
								/>
								El cambio #{activo.adenda.id.toString()} necesita tu aprobación
								{pendienteDeposito > 0n
									? ` y ${formatUsdc(pendienteDeposito, { compact: true })}`
									: ""}
							</span>
							<Link
								to={rutaAdenda(activo.id, activo.adenda.id)}
								className={botonPrimario}
							>
								Revisar
							</Link>
						</>
					)}
				</div>
			</header>

			<section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-xs text-texto-secundario">
						Depositado
					</span>
					<strong className="font-marca text-3xl font-normal">
						{formatUsdc(activo.tablero.funded, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						fondo asegurado · {nodosActivos.length} partes
					</span>
				</div>

				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-xs text-texto-secundario">
						Pendiente de ti
					</span>
					<strong className="font-marca text-3xl font-normal">
						{formatUsdc(pendienteDeposito, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						{activo.adenda
							? `cambio #${activo.adenda.id.toString()} por aprobar`
							: "sin cambios pendientes"}
					</span>
				</div>

				<div className={`${panel} grid gap-2`}>
					<span className="font-etiqueta text-xs text-texto-secundario">
						Avance
					</span>
					<strong className="font-marca text-3xl font-normal">
						{avancePct}%
					</strong>
					<div className="grid grid-cols-5 gap-1">
						{[0, 1, 2, 3, 4].map((idx) => (
							<span
								key={idx}
								className={`h-1.5 ${
									idx < segmentosActivos ? "bg-accion" : "bg-borde"
								}`}
							/>
						))}
					</div>
				</div>
			</section>

			<div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
				<section className={`${panel} grid gap-4`}>
					<div className="flex items-center justify-between gap-2">
						<h2 className="m-0 font-marca text-lg font-normal">
							Avance del proyecto
						</h2>
						<Link
							to={`/cliente/p/${activo.id.toString()}`}
							className="text-xs font-medium text-texto no-underline hover:underline"
						>
							Ver detalle →
						</Link>
					</div>
					<p className="m-0 font-etiqueta text-xs text-texto-secundario">
						cobertura del fondo · {formatBps(activo.tablero.coverage_bps)} ·
						hitos {listos}/{nodosActivos.length}
					</p>
					<div className="grid gap-2">
						{nodosActivos.map((nodo) => (
							<div
								key={nodo.id.toString()}
								className="flex items-center justify-between gap-2 text-sm"
							>
								<span>
									Entregable #{nodo.id.toString()} ·{" "}
									<span className="font-etiqueta text-xs text-texto-secundario">
										{formatUsdc(nodo.amount, { compact: true })}
									</span>
								</span>
								<span
									className={`px-2 py-0.5 text-xs ${
										nodo.status === "Released" || nodo.status === "Approved"
											? "bg-exito-fondo text-exito-texto"
											: nodo.status === "Disputed" || nodo.status === "Draft"
												? "bg-riesgo-fondo text-riesgo-texto"
												: "bg-revision-fondo text-revision-texto"
									}`}
								>
									{nodo.status === "Released" || nodo.status === "Approved"
										? "Lista"
										: nodo.status}
								</span>
							</div>
						))}
					</div>
				</section>

				<section className={`${panel} grid content-start gap-4`}>
					<div>
						<h2 className="m-0 font-marca text-lg font-normal">
							Pendientes tuyos
						</h2>
						<p className="m-0 mt-0.5 text-xs text-texto-secundario">
							{activo.adenda ? "Acciones esperando tu firma" : "Todo al día"}
						</p>
					</div>

					<div className="grid divide-y divide-borde">
						{activo.adenda && (
							<div className="grid gap-2 py-3 first:pt-0">
								<strong className="text-sm font-medium">
									Aprobar cambio #{activo.adenda.id.toString()}
								</strong>
								<span className="font-etiqueta text-xs text-texto-secundario">
									firmas {activo.adenda.signatures.length}/
									{activo.adenda.required_signers.length}
								</span>
								<div>
									<Link
										to={rutaAdenda(activo.id, activo.adenda.id)}
										className={botonPrimario}
									>
										Revisar
									</Link>
								</div>
							</div>
						)}
						<div className="grid gap-2 py-3 last:pb-0">
							<strong className="text-sm font-medium">
								{pendienteDeposito > 0n
									? `Depositar ${formatUsdc(pendienteDeposito, { compact: true })}`
									: "Consultar bóveda y depósitos"}
							</strong>
							<span className="text-xs text-texto-secundario">
								entra al fondo asegurado al acreditar
							</span>
							<div>
								<Link
									to={`/cliente/p/${activo.id.toString()}/depositos`}
									className={botonPrimario}
								>
									Depositar
								</Link>
							</div>
						</div>
					</div>
				</section>

				<section className={`${panel} grid gap-3`}>
					<h2 className="m-0 font-marca text-lg font-normal">Cambios</h2>
					<div className="grid divide-y divide-borde text-sm">
						{activo.adenda && (
							<div className="flex items-center justify-between gap-2 py-2.5">
								<div>
									<p className="m-0 font-etiqueta text-xs">
										v{(activo.proyecto.version + 1n).toString()} · cambio #
										{activo.adenda.id.toString()}
									</p>
									<p className="m-0 font-etiqueta text-[11px] text-texto-secundario">
										firmas {activo.adenda.signatures.length}/
										{activo.adenda.required_signers.length}
									</p>
								</div>
								<span className="bg-revision-fondo px-2 py-0.5 text-xs text-revision-texto">
									En curso
								</span>
							</div>
						)}
						<div className="flex items-center justify-between gap-2 py-2.5">
							<div>
								<p className="m-0 font-etiqueta text-xs">
									v{activo.proyecto.version.toString()} · acuerdo vigente
								</p>
								<p className="m-0 font-etiqueta text-[11px] text-texto-secundario">
									presupuesto{" "}
									{formatUsdc(activo.tablero.budget, { compact: true })}
								</p>
							</div>
							<span className="bg-exito-fondo px-2 py-0.5 text-xs text-exito-texto">
								Firmada
							</span>
						</div>
					</div>
					<div className="bg-violeta-fondo px-3 py-2 font-etiqueta text-xs text-violeta-texto">
						{formatUsdc(activo.tablero.funded, { compact: true })} asegurado →{" "}
						{formatUsdc(activo.tablero.budget, { compact: true })} total
					</div>
				</section>

				<section className={`${panel} grid content-start gap-3`}>
					<h2 className="m-0 font-marca text-lg font-normal">
						Mis movimientos
					</h2>
					<ul className="m-0 grid list-none gap-2.5 p-0 font-etiqueta text-xs text-texto-secundario">
						<li className="flex items-center gap-2">
							<span className="size-2 rounded-full bg-violeta" />
							depósito {formatUsdc(activo.tablero.funded, { compact: true })} ·
							fondo asegurado
						</li>
						{activo.adenda && (
							<li className="flex items-center gap-2">
								<span className="size-2 rounded-full bg-violeta" />
								aprobación pendiente · cambio #{activo.adenda.id.toString()}
							</li>
						)}
						<li className="flex items-center gap-2">
							<span className="size-2 rounded-full bg-violeta" />
							<Link
								to={`/cliente/p/${activo.id.toString()}?vista=mapa`}
								className="text-texto no-underline hover:underline"
							>
								ver mapa DAG y cuellos de botella →
							</Link>
						</li>
					</ul>
				</section>
			</div>
		</div>
	)
}
