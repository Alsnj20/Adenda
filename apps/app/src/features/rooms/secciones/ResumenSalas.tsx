import { Link } from "react-router-dom"
import {
	botonPrimario,
	botonSecundario,
	panel,
} from "../../../styles/controles"
import { fechaBreve } from "../../proyectos/modelo"
import { NuevoProyectoEmpresa } from "../AccesoEmpresa"
import { ActionMessage } from "../room-ui"
import { TourBienvenida } from "../TourBienvenida"
import { formatoMontoSala, useFinanzasSalas } from "./FinanzasSalas"
import { SinProyectos } from "./PanelSeccion"
import {
	estadosProyecto,
	rolesProyecto,
	useProyectosSala,
} from "./ProyectosSala"

function nombreSaludo(correo?: string): string {
	if (!correo) return "Equipo"
	const local = correo.split("@")[0] ?? "Equipo"
	return local.charAt(0).toUpperCase() + local.slice(1)
}

export function ResumenSalas({
	userId,
	correo,
	empresa,
}: {
	userId: string
	correo?: string
	empresa: boolean
}) {
	const consulta = useProyectosSala(userId)
	const proyectos = consulta.data?.projects
	const finanzas = useFinanzasSalas(userId, proyectos)
	const salasPorId = new Map(
		finanzas.salas.map((sala) => [sala.projectId, sala]),
	)
	const finanzasPorId = new Map(
		finanzas.conFondos.map((item) => [item.sala.projectId, item]),
	)
	const ahora = BigInt(Math.floor(Date.now() / 1000))
	const entregables = finanzas.salas.flatMap((sala) =>
		sala.deliverables.map((entregable) => ({ sala, entregable })),
	)
	const enRevision = entregables.filter(({ entregable }) =>
		["delivered", "disputed"].includes(entregable.status?.toLowerCase() ?? ""),
	).length

	const proximo = entregables.reduce<
		{ fecha: bigint; titulo: string; proyecto: string } | undefined
	>((anterior, { sala, entregable }) => {
		const fecha = BigInt(entregable.deadline ?? "0")
		if (
			fecha < ahora ||
			["approved", "released", "cancelled"].includes(
				entregable.status?.toLowerCase() ?? "",
			)
		) {
			return anterior
		}
		return !anterior || fecha < anterior.fecha
			? { fecha, titulo: entregable.title, proyecto: sala.name }
			: anterior
	}, undefined)

	const pendientes = finanzas.salas.flatMap((sala) => {
		const items: {
			clave: string
			proyectoId: string
			titulo: string
			accion: string
		}[] = []
		if (sala.role === "client" && sala.scope && !sala.scope.accepted) {
			items.push({
				clave: `alcance-${sala.projectId}`,
				proyectoId: sala.projectId,
				titulo: `Aprobar alcance (rev. ${sala.scope.revision}) · ${sala.name}`,
				accion: "Revisar alcance",
			})
		}
		if (sala.pendingAmendment) {
			items.push({
				clave: `adenda-${sala.projectId}`,
				proyectoId: sala.projectId,
				titulo: `Aprobar cambio #${sala.pendingAmendment.id} · ${sala.name}`,
				accion: "Revisar",
			})
		}
		const porPagar = sala.deliverables.filter(
			(item) => item.status?.toLowerCase() === "approved",
		).length
		if (porPagar > 0) {
			items.push({
				clave: `pagos-${sala.projectId}`,
				proyectoId: sala.projectId,
				titulo: `Pagar lote (${porPagar}) · ${sala.name}`,
				accion: "Pagar",
			})
		}
		return items
	})

	const actividad = [
		...entregables
			.flatMap(({ sala, entregable }) =>
				(entregable.disputes ?? []).map((log, i) => ({
					id: `${sala.projectId}-${entregable.id}-${i}`,
					texto: `${entregable.title} · ${log.note}`,
					meta: sala.name,
				})),
			)
			.slice(0, 4),
		...(proyectos ?? []).slice(0, 4).map((p) => ({
			id: `proj-${p.project_id}`,
			texto: `${p.name} · ${estadosProyecto[p.status]}`,
			meta: p.role ? rolesProyecto[p.role] : "Proyecto",
		})),
	].slice(0, 6)

	const totalProyectos = proyectos?.length ?? 0
	const destinoHero = pendientes[0]
		? `/rooms/${pendientes[0].proyectoId}`
		: "/proyectos"

	return (
		<div className="grid gap-6">
			<TourBienvenida userId={userId} />
			<section className="flex flex-wrap items-center justify-between gap-4 rounded-panel bg-navegacion px-6 py-6 text-texto-inverso">
				<div className="grid gap-1.5">
					<h1 className="m-0 font-marca text-[clamp(1.25rem,2.3vw,1.65rem)] leading-snug font-normal text-texto-inverso">
						Hola, {nombreSaludo(correo)} — {totalProyectos}{" "}
						{totalProyectos === 1 ? "proyecto" : "proyectos"}
						{pendientes.length > 0 &&
							` · ${pendientes.length} ${pendientes.length === 1 ? "pendiente" : "pendientes"}`}
					</h1>
					<p className="m-0 font-app text-sm text-accion">
						Asegurado{" "}
						{finanzas.tieneTotales ? formatoMontoSala(finanzas.asegurado) : "—"}{" "}
						· En revisión {finanzas.tieneTotales ? enRevision : "—"} · Por
						fondear{" "}
						{finanzas.tieneTotales
							? formatoMontoSala(finanzas.porFondear)
							: "—"}
					</p>
				</div>
				<Link to={destinoHero} className={botonPrimario}>
					{pendientes.length > 0 ? "Revisar" : "Ver proyectos"}
				</Link>
			</section>

			<p className="m-0 text-sm text-texto-secundario">
				Tus proyectos, dinero y pendientes en un vistazo
			</p>

			<dl
				aria-label="Indicadores globales"
				className="m-0 grid grid-cols-2 gap-4 tabular-nums xl:grid-cols-4"
			>
				<div className="grid content-start gap-2 rounded-panel border-0 bg-[#F7FDF8] p-5 sm:p-6">
					<dt className="flex items-center gap-2 font-etiqueta text-[11px] tracking-wider text-texto-secundario uppercase">
						<span aria-hidden="true" className="size-1.5 shrink-0 bg-accion" />
						Asegurado total
					</dt>
					<dd className="m-0 font-marca text-[1.75rem] leading-tight font-normal text-texto">
						{finanzas.tieneTotales ? formatoMontoSala(finanzas.asegurado) : "—"}
					</dd>
				</div>
				<div className="grid content-start gap-2 rounded-panel border-0 bg-[#FFFCF5] p-5 sm:p-6">
					<dt className="flex items-center gap-2 font-etiqueta text-[11px] tracking-wider text-texto-secundario uppercase">
						<span aria-hidden="true" className="size-1.5 shrink-0 bg-sol" />
						En revisión
					</dt>
					<dd className="m-0 font-marca text-[1.75rem] leading-tight font-normal text-texto">
						{finanzas.tieneTotales ? enRevision : "—"}
					</dd>
				</div>
				<div className="grid content-start gap-2 rounded-panel border-0 bg-[#FAF8FF] p-5 sm:p-6">
					<dt className="flex items-center gap-2 font-etiqueta text-[11px] tracking-wider text-texto-secundario uppercase">
						<span aria-hidden="true" className="size-1.5 shrink-0 bg-uva" />
						Por fondear
					</dt>
					<dd className="m-0 font-marca text-[1.75rem] leading-tight font-normal text-texto">
						{finanzas.tieneTotales
							? formatoMontoSala(finanzas.porFondear)
							: "—"}
					</dd>
				</div>
				<div className="grid content-start gap-2 rounded-panel border-0 bg-[#F6FBFF] p-5 sm:p-6">
					<dt className="flex items-center gap-2 font-etiqueta text-[11px] tracking-wider text-texto-secundario uppercase">
						<span aria-hidden="true" className="size-1.5 shrink-0 bg-aqua" />
						Vence
					</dt>
					<dd className="m-0 font-marca text-[1.5rem] leading-tight font-normal text-texto">
						{proximo ? `${proximo.titulo} · ${fechaBreve(proximo.fecha)}` : "—"}
					</dd>
				</div>
			</dl>

			<ActionMessage error={consulta.error?.message} />

			{proyectos?.length === 0 ? (
				<div
					data-tour="inicio-proyectos"
					className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
				>
					<SinProyectos
						descripcion={
							empresa
								? "Crea tu primer proyecto para invitar al cliente y al equipo, o acepta una invitación."
								: "Si te invitaron, abre el enlace de tu correo para unirte al proyecto."
						}
					/>
					{empresa ? (
						<div
							className={`${panel} flex flex-col items-center justify-center gap-3 text-center`}
						>
							<span className="font-etiqueta text-lg text-texto-secundario">
								≡
							</span>
							<p className="m-0 text-sm text-texto-secundario">
								¿Listo para empezar?
							</p>
							<NuevoProyectoEmpresa userId={userId} />
						</div>
					) : (
						<div
							className={`${panel} flex flex-col items-center justify-center gap-3 text-center`}
						>
							<span className="font-etiqueta text-[11px] tracking-wider text-texto-secundario uppercase">
								Acceso empresa
							</span>
							<p className="m-0 font-marca text-lg font-normal text-texto">
								¿Eres una empresa?
							</p>
							<p className="m-0 max-w-xs text-xs text-texto-secundario">
								Solicita acceso para crear tus propios proyectos, invitar
								clientes y gestionar pagos.
							</p>
							<Link
								to="/configuracion#acceso-empresa"
								className={botonPrimario}
							>
								Solicitar cuenta de empresa
							</Link>
						</div>
					)}
				</div>
			) : (
				<section
					data-tour="inicio-proyectos"
					aria-label="Tus proyectos"
					className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
				>
					{(proyectos ?? []).slice(0, empresa ? 5 : 6).map((proyecto, idx) => {
						const sala = salasPorId.get(proyecto.project_id)
						const fin = finanzasPorId.get(proyecto.project_id)
						const pct =
							fin && fin.presupuesto > 0n
								? Math.min(
										100,
										Number((fin.asegurado * 100n) / fin.presupuesto),
									)
								: proyecto.status === "completed"
									? 100
									: 0
						const equipo =
							sala?.members
								.map((m) => m.email.split("@")[0])
								.slice(0, 5)
								.join(" · ") ?? null

						return (
							<article
								key={proyecto.project_id}
								className={`${panel} flex min-w-0 flex-col justify-between gap-4`}
							>
								<div className="grid gap-3">
									<h2 className="m-0 font-marca text-xl font-normal wrap-anywhere text-texto">
										{proyecto.name}
									</h2>

									<div className="flex flex-wrap gap-2">
										<span
											className={`rounded-control px-2.5 py-0.5 text-xs font-normal ${
												proyecto.status === "active"
													? "bg-exito-fondo text-exito-texto"
													: proyecto.status === "draft"
														? "bg-amarillo-espera/70 text-texto"
														: "bg-fondo text-texto-secundario"
											}`}
										>
											{estadosProyecto[proyecto.status]}
										</span>
										{sala?.role === "client" &&
											sala.scope &&
											!sala.scope.accepted && (
												<span className="rounded-control bg-accion px-2.5 py-0.5 font-etiqueta text-[11px] font-medium text-accion-texto uppercase">
													Alcance por aprobar
												</span>
											)}
										{sala?.pendingAmendment && (
											<span className="rounded-control bg-revision-fondo px-2.5 py-0.5 text-xs font-normal text-revision-texto">
												Adenda #{sala.pendingAmendment.id}
											</span>
										)}
										{proyecto.chain_project_id && (
											<span className="rounded-control bg-info-fondo px-2.5 py-0.5 text-xs font-normal text-info-texto">
												Stellar #{proyecto.chain_project_id}
											</span>
										)}
									</div>

									<p className="m-0 text-sm text-texto-secundario">
										{fin
											? `Compromiso ${formatoMontoSala(fin.presupuesto)} · Asegurado ${formatoMontoSala(fin.asegurado)} · ${pct}%`
											: proyecto.role
												? `Rol: ${rolesProyecto[proyecto.role]} · ${estadosProyecto[proyecto.status]}`
												: estadosProyecto[proyecto.status]}
									</p>

									<div className="h-1.5 w-full overflow-hidden bg-fondo-niebla">
										<div
											className="h-full bg-accion transition-all"
											style={{ width: `${pct}%` }}
										/>
									</div>

									{equipo && (
										<p className="m-0 text-xs text-texto-secundario">
											Equipo: {equipo}
										</p>
									)}
								</div>

								<div>
									<Link
										to={`/rooms/${proyecto.project_id}`}
										className={idx === 0 ? botonPrimario : botonSecundario}
									>
										Entrar
									</Link>
								</div>
							</article>
						)
					})}

					{empresa ? (
						<div
							className={`${panel} flex min-h-56 flex-col items-center justify-center gap-3 text-center`}
						>
							<span
								aria-hidden="true"
								className="font-etiqueta text-xl text-texto-secundario"
							>
								≡
							</span>
							<p className="m-0 text-sm text-texto-secundario">
								¿Otro proyecto en mente?
							</p>
							<NuevoProyectoEmpresa userId={userId} />
						</div>
					) : (
						<div
							className={`${panel} flex min-h-56 flex-col items-center justify-center gap-3 text-center`}
						>
							<span className="font-etiqueta text-[11px] tracking-wider text-texto-secundario uppercase">
								Acceso empresa
							</span>
							<p className="m-0 font-marca text-lg font-normal text-texto">
								¿Eres una empresa?
							</p>
							<p className="m-0 max-w-xs text-xs text-texto-secundario">
								Solicita acceso para crear tus propios proyectos.
							</p>
							<Link
								to="/configuracion#acceso-empresa"
								className={botonPrimario}
							>
								Solicitar cuenta de empresa
							</Link>
						</div>
					)}
				</section>
			)}

			<div className="grid items-start gap-4 lg:grid-cols-2">
				<section className={`${panel} grid gap-4`}>
					<h2 className="m-0 font-marca text-lg font-normal text-texto">
						Pendientes
					</h2>
					{pendientes.length > 0 ? (
						<ul className="m-0 grid list-none gap-3 p-0 text-sm">
							{pendientes.map(({ clave, proyectoId, titulo, accion }) => (
								<li
									key={clave}
									className="flex flex-wrap items-center justify-between gap-3"
								>
									<span className="min-w-0 wrap-anywhere text-texto">
										{titulo}
									</span>
									<Link to={`/rooms/${proyectoId}`} className={botonPrimario}>
										{accion}
									</Link>
								</li>
							))}
						</ul>
					) : (
						<p className="m-0 text-sm text-texto-secundario">
							{finanzas.pendientes
								? "Cargando pendientes…"
								: "Todo al día. No hay adendas ni pagos pendientes."}
						</p>
					)}
				</section>

				<section className={`${panel} grid gap-4`}>
					<h2 className="m-0 font-marca text-lg font-normal text-texto">
						Actividad
					</h2>
					{actividad.length > 0 ? (
						<ul className="m-0 grid list-none gap-2.5 p-0 text-sm">
							{actividad.map((item) => (
								<li key={item.id} className="flex items-center gap-2.5">
									<span
										aria-hidden="true"
										className="size-2 shrink-0 bg-accion"
									/>
									<span className="min-w-0 truncate text-texto">
										{item.texto}
									</span>
									<span className="ms-auto shrink-0 font-etiqueta text-xs text-texto-secundario">
										{item.meta}
									</span>
								</li>
							))}
						</ul>
					) : (
						<p className="m-0 text-sm text-texto-secundario">
							La actividad de tus salas aparecerá aquí.
						</p>
					)}
				</section>
			</div>
		</div>
	)
}
