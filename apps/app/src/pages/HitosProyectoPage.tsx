import { useState } from "react"
import { Link, useParams } from "react-router-dom"
import { RoleBadge } from "../components/RoleBadge"
import { agruparNodosPorBeneficiario } from "../features/tablero/nodosPorBeneficiario"
import { SubnavProyecto } from "../features/tablero/SubnavProyecto"
import { useTableroProyecto } from "../features/tablero/useTableroProyecto"
import { useProjectMeta } from "../hooks/useProjectMeta"
import { parseAdendaError } from "../lib/adenda-errors"
import { formatDeadline, formatUsdc, shortAddr } from "../lib/adenda-format"
import { botonPrimario, botonSecundario, panel } from "../styles/controles"

type FiltroHito = "todos" | "pendientes" | "revision" | "listos"

export default function HitosProyectoPage() {
	const { pid: pidParam } = useParams<{ pid: string }>()
	const t = useTableroProyecto(pidParam)
	const { getNode } = useProjectMeta(t.pid)
	const [filtro, setFiltro] = useState<FiltroHito>("todos")

	if (t.pid == null) {
		return (
			<div className={`${panel} grid gap-3`}>
				<p className="m-0 text-sm text-riesgo-texto" role="alert">
					ID de proyecto inválido: {pidParam}
				</p>
				<Link to="/proyectos" className={`${botonSecundario} w-fit`}>
					Volver a proyectos
				</Link>
			</div>
		)
	}

	if (t.isLoading && !t.dashboard) {
		return (
			<p className={`${panel} m-0 text-sm text-texto-secundario`} role="status">
				Cargando hitos y evidencias del proyecto #{t.pid.toString()}…
			</p>
		)
	}

	if (t.error || !t.dashboard || !t.project) {
		return (
			<div className={`${panel} grid gap-3`}>
				<p className="m-0 text-sm text-riesgo-texto" role="alert">
					{t.error
						? parseAdendaError(t.error).message
						: "Proyecto no encontrado."}
				</p>
				<Link to="/proyectos" className={`${botonSecundario} w-fit`}>
					Volver a proyectos
				</Link>
			</div>
		)
	}

	const activos = t.dashboard.nodes.filter((n) => n.status !== "Cancelled")
	const filtrados = activos.filter((n) => {
		if (filtro === "pendientes") {
			return n.status === "Draft" || n.status === "Funded"
		}
		if (filtro === "revision") {
			return n.status === "Delivered" || n.status === "Disputed"
		}
		if (filtro === "listos") {
			return n.status === "Approved" || n.status === "Released"
		}
		return true
	})
	const gruposPorBeneficiario = agruparNodosPorBeneficiario(filtrados)

	return (
		<div className="grid gap-6 text-texto">
			<header className="grid gap-3">
				<SubnavProyecto pid={t.pid} actual="hitos" />

				<div className="flex flex-wrap items-center gap-2">
					<h1 className="m-0 font-marca text-[clamp(1.75rem,3vw,2.25rem)] font-medium">
						Hitos · {t.projectMeta?.name || `Proyecto #${t.pid.toString()}`}
					</h1>
					<RoleBadge role={t.role} />
				</div>
				<p className="m-0 text-sm text-texto-secundario">
					Listas de verificación, evidencias ancladas y aprobaciones por
					entregable.
				</p>
			</header>

			<div
				className="flex flex-wrap gap-2"
				role="tablist"
				aria-label="Filtrar hitos"
			>
				{(
					[
						["todos", `Todos (${activos.length})`],
						[
							"pendientes",
							`Pendientes (${activos.filter((n) => n.status === "Draft" || n.status === "Funded").length})`,
						],
						[
							"revision",
							`En revisión (${activos.filter((n) => n.status === "Delivered" || n.status === "Disputed").length})`,
						],
						[
							"listos",
							`Listos (${activos.filter((n) => n.status === "Approved" || n.status === "Released").length})`,
						],
					] as [FiltroHito, string][]
				).map(([clave, etiqueta]) => (
					<button
						key={clave}
						type="button"
						role="tab"
						aria-selected={filtro === clave}
						onClick={() => setFiltro(clave)}
						className={`min-h-10 cursor-pointer rounded-control border px-3 py-1.5 text-sm font-semibold ${
							filtro === clave
								? "border-navegacion bg-navegacion text-texto-inverso"
								: "border-borde bg-superficie text-texto hover:bg-fondo"
						}`}
					>
						{etiqueta}
					</button>
				))}
			</div>

			{filtrados.length === 0 ? (
				<p className={`${panel} m-0 text-sm text-texto-secundario`}>
					No hay hitos en esta categoría.
				</p>
			) : (
				<div className="grid gap-6">
					{gruposPorBeneficiario.map((grupo) => (
						<section key={grupo.clave || "sin-asignar"} className="grid gap-3">
							<h2 className="m-0 flex flex-wrap items-baseline gap-x-2 text-base">
								<span className="font-marca font-bold text-texto">
									{grupo.etiqueta}
								</span>
								<span className="text-sm text-texto-secundario">
									· {grupo.cantidad} {grupo.cantidad === 1 ? "hito" : "hitos"} ·{" "}
									{formatUsdc(grupo.subtotal, { compact: true })}
								</span>
							</h2>
							<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
								{grupo.nodos.map((nodo) => {
									const meta = getNode(nodo.id)
									const bitacora = t.disputes.filter(
										(d) => d.nid === Number(nodo.id),
									)
									const puedeAprobar =
										(t.role.isFunder || t.role.isArbiter) &&
										(nodo.status === "Funded" || nodo.status === "Delivered") &&
										!nodo.blocked

									return (
										<article
											key={nodo.id.toString()}
											className={`${panel} flex flex-col justify-between gap-4 p-5`}
										>
											<div className="grid gap-2">
												<div className="flex flex-wrap items-start justify-between gap-2">
													<div>
														<span className="font-etiqueta text-xs text-texto-secundario">
															Entregable #{nodo.id.toString()}
														</span>
														<h2 className="m-0 font-marca text-lg font-bold">
															{meta?.title ||
																`Entregable #${nodo.id.toString()}`}
														</h2>
													</div>
													<strong className="font-etiqueta text-base">
														{formatUsdc(nodo.amount, { compact: true })}
													</strong>
												</div>

												<div className="flex flex-wrap items-center gap-2 text-xs">
													<span
														className={`rounded-control px-2 py-0.5 font-semibold ${
															nodo.status === "Released" ||
															nodo.status === "Approved"
																? "bg-exito-fondo text-exito-texto"
																: nodo.status === "Disputed" ||
																		nodo.status === "Draft"
																	? "bg-riesgo-fondo text-riesgo-texto"
																	: "bg-revision-fondo text-revision-texto"
														}`}
													>
														{nodo.status}
													</span>
													<span className="text-texto-secundario">
														Encargado: {shortAddr(nodo.payee)}
													</span>
													<span className="text-texto-secundario">
														· Vence: {formatDeadline(nodo.deadline)}
													</span>
												</div>

												{meta?.description && (
													<p className="m-0 text-sm text-texto-secundario">
														{meta.description}
													</p>
												)}

												{(meta?.evidenceURIs?.length ||
													bitacora.length > 0) && (
													<div className="rounded-control border border-borde bg-fondo p-3 text-xs">
														<span className="font-semibold text-texto">
															Respaldos y bitácora
														</span>
														<ul className="m-0 mt-1.5 grid list-none gap-1 p-0 text-texto-secundario">
															{meta?.evidenceURIs?.map((uri) => (
																<li key={uri} className="truncate">
																	• Evidencia: {uri}
																</li>
															))}
															{bitacora.slice(0, 3).map((ev) => (
																<li key={ev.id}>
																	• [{ev.action}] {ev.note}
																</li>
															))}
														</ul>
													</div>
												)}
											</div>

											<div className="flex flex-wrap items-center justify-between gap-2 border-0 border-t border-solid border-borde pt-3">
												<Link
													to={`/p/${t.pid?.toString()}`}
													className="text-xs font-semibold text-texto-secundario no-underline hover:text-texto hover:underline"
												>
													Ver en tablero →
												</Link>
												<div className="flex flex-wrap gap-2">
													{puedeAprobar && (
														<button
															type="button"
															className={`${botonPrimario} cursor-pointer`}
															disabled={Boolean(t.busyAction)}
															onClick={() => void t.handleApproveNode(nodo)}
														>
															Aprobar
														</button>
													)}
													{nodo.status === "Approved" && (
														<button
															type="button"
															className={`${botonPrimario} cursor-pointer`}
															disabled={Boolean(t.busyAction)}
															onClick={() =>
																void t.handleReleaseBatch([nodo.id])
															}
														>
															Liberar pago
														</button>
													)}
												</div>
											</div>
										</article>
									)
								})}
							</div>
						</section>
					))}
				</div>
			)}
		</div>
	)
}
