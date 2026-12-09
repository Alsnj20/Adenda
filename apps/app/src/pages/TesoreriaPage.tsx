import { Link } from "react-router-dom"
import { PanelRetiroOffRamp } from "../features/empresa/PanelRetiroOffRamp"
import { calcularResumenTesoreria } from "../features/perspectiva/modelo"
import { usePerspectiva } from "../features/perspectiva/usePerspectiva"
import { ESTADOS, estadoProyecto } from "../features/proyectos/modelo"
import { useProyectos } from "../features/proyectos/useProyectos"
import { useAllProjectsMeta } from "../hooks/useProjectMeta"
import { formatUsdc, shortAddr } from "../lib/adenda-format"
import { panel } from "../styles/controles"

export default function TesoreriaPage() {
	const { consulta } = useProyectos()
	const { getMeta } = useAllProjectsMeta()
	const { retirosLocales } = usePerspectiva()

	const proyectos = consulta.data?.proyectos ?? []
	const resumen = calcularResumenTesoreria(proyectos)
	const nombreProyecto = (pid: bigint) =>
		getMeta(pid)?.name || `Proyecto #${pid.toString()}`

	const movimientosOnChain = proyectos.flatMap((item) =>
		item.tablero.nodes
			.filter((n) => n.status === "Released" || n.status === "Approved")
			.map((n) => ({
				id: `${item.id.toString()}-${n.id.toString()}`,
				titulo: `${nombreProyecto(item.id)} · Entregable #${n.id.toString()}`,
				detalle:
					n.status === "Released"
						? `Pago a ${shortAddr(n.payee)}`
						: `Listo para liberar a ${shortAddr(n.payee)}`,
				monto: n.amount,
				estado: n.status,
			})),
	)

	const retirosEmpresa = retirosLocales.filter((r) => r.rol === "empresa")

	return (
		<div className="grid gap-6 text-texto">
			<header>
				<h1 className="m-0 font-marca text-3xl font-normal">Tesorería</h1>
				<p className="m-0 mt-1 text-sm text-texto-secundario">
					Todo tu dinero, todos los proyectos. Aquí miras; en Dinero actúas.
				</p>
			</header>

			<section
				className="grid grid-cols-1 gap-4 sm:grid-cols-3"
				aria-label="Resumen global de tesorería"
			>
				<div className={`${panel} grid gap-1.5`}>
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						Asegurado
					</span>
					<strong className="font-marca text-3xl font-normal">
						{formatUsdc(resumen.asegurado, { compact: true })}
					</strong>
				</div>
				<div className={`${panel} grid gap-1.5`}>
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						Pagado
					</span>
					<strong className="font-marca text-3xl font-normal">
						{formatUsdc(resumen.pagado, { compact: true })}
					</strong>
				</div>
				<div className={`${panel} grid gap-1.5`}>
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						Pendiente cobrar cliente
					</span>
					<strong className="font-marca text-3xl font-normal">
						{formatUsdc(resumen.porCobrarCliente, { compact: true })}
					</strong>
				</div>
			</section>

			<div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
				<div className="grid gap-6">
					<section className={`${panel} grid gap-5`}>
						<h2 className="m-0 font-marca text-lg font-normal">Por proyecto</h2>
						{proyectos.length === 0 ? (
							<p className="m-0 text-sm text-texto-secundario">
								Aún no hay proyectos cargados para consolidar.
							</p>
						) : (
							<div className="grid divide-y divide-borde">
								{proyectos.map((item) => {
									const pagado = item.tablero.nodes
										.filter((n) => n.status === "Released")
										.reduce((acc, n) => acc + n.amount, 0n)
									const base =
										item.tablero.budget > 0n ? item.tablero.budget : 1n
									const pctAseg = Math.min(
										100,
										Number((item.tablero.funded * 100n) / base),
									)
									const pctPag = Math.min(100, Number((pagado * 100n) / base))
									const est = estadoProyecto(item)
									return (
										<article
											key={item.id.toString()}
											className="grid gap-3 py-4 first:pt-0 last:pb-0"
										>
											<div className="flex flex-wrap items-center justify-between gap-2">
												<div className="flex flex-wrap items-center gap-2">
													<strong className="font-marca text-base font-medium">
														{nombreProyecto(item.id)}
													</strong>
													<span
														className={`px-2 py-0.5 text-xs ${
															est === "revision"
																? "bg-revision-fondo text-revision-texto"
																: "bg-exito-fondo text-exito-texto"
														}`}
													>
														{ESTADOS[est]}
													</span>
												</div>
												<Link
													to={`/p/${item.id.toString()}/dinero`}
													className="text-xs font-medium text-texto no-underline hover:underline"
												>
													Ir a Dinero →
												</Link>
											</div>

											<p className="m-0 text-xs text-texto-secundario">
												Compromiso{" "}
												{formatUsdc(item.tablero.budget, { compact: true })} ·
												Asegurado{" "}
												{formatUsdc(item.tablero.funded, { compact: true })} ·
												Pagado {formatUsdc(pagado, { compact: true })}
											</p>

											<div className="grid gap-2 font-etiqueta text-[11px]">
												<div className="grid grid-cols-[90px_minmax(0,1fr)_76px] items-center gap-3">
													<span className="text-texto-secundario">
														COMPROMISO
													</span>
													<div className="h-1.5 bg-borde">
														<div className="h-full w-full bg-navegacion" />
													</div>
													<span className="text-right">
														{formatUsdc(item.tablero.budget, { compact: true })}
													</span>
												</div>
												<div className="grid grid-cols-[90px_minmax(0,1fr)_76px] items-center gap-3">
													<span className="text-texto-secundario">
														ASEGURADO
													</span>
													<div className="h-1.5 bg-borde">
														<div
															className="h-full bg-accion"
															style={{ width: `${pctAseg}%` }}
														/>
													</div>
													<span className="text-right">
														{formatUsdc(item.tablero.funded, { compact: true })}
													</span>
												</div>
												<div className="grid grid-cols-[90px_minmax(0,1fr)_76px] items-center gap-3">
													<span className="text-texto-secundario">PAGADO</span>
													<div className="h-1.5 bg-borde">
														<div
															className="h-full bg-violeta"
															style={{ width: `${pctPag}%` }}
														/>
													</div>
													<span className="text-right">
														{formatUsdc(pagado, { compact: true })}
													</span>
												</div>
											</div>
										</article>
									)
								})}
							</div>
						)}
					</section>

					<section className={`${panel} grid gap-3`}>
						<h2 className="m-0 font-marca text-lg font-normal">Movimientos</h2>
						{movimientosOnChain.length === 0 && retirosEmpresa.length === 0 ? (
							<p className="m-0 text-sm text-texto-secundario">
								Todavía no se registran pagos liberados ni solicitudes locales.
							</p>
						) : (
							<ul className="m-0 grid list-none gap-2.5 p-0 text-sm">
								{movimientosOnChain.map((mov) => (
									<li
										key={mov.id}
										className="flex flex-wrap items-center justify-between gap-2"
									>
										<span className="flex items-center gap-2.5">
											<span
												className={`size-2 shrink-0 ${
													mov.estado === "Released" ? "bg-violeta" : "bg-accion"
												}`}
												aria-hidden="true"
											/>
											<span>
												{mov.titulo} ·{" "}
												<span className="text-texto-secundario">
													{mov.detalle}
												</span>
											</span>
										</span>
										<span
											className={`font-etiqueta text-xs ${
												mov.estado === "Released"
													? "text-texto"
													: "text-verde-ir"
											}`}
										>
											{mov.estado === "Released" ? "-" : "+"}
											{formatUsdc(mov.monto, { compact: true })}
										</span>
									</li>
								))}
								{retirosEmpresa.map((ret) => (
									<li
										key={ret.id}
										className="flex flex-wrap items-center justify-between gap-2"
									>
										<span className="flex items-center gap-2.5">
											<span
												className="size-2 shrink-0 bg-violeta"
												aria-hidden="true"
											/>
											<span>
												Retiro · {ret.destinoEtiqueta}{" "}
												<span className="text-xs text-texto-secundario">
													(pendiente off-ramp)
												</span>
											</span>
										</span>
										<span className="font-etiqueta text-xs text-texto">
											-{formatUsdc(BigInt(ret.montoStroops), { compact: true })}
										</span>
									</li>
								))}
							</ul>
						)}
					</section>
				</div>

				<PanelRetiroOffRamp rol="empresa" />
			</div>
		</div>
	)
}
