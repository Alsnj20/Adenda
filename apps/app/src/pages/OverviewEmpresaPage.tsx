import { useState } from "react"
import { Link } from "react-router-dom"
import { PanelProyectoDestacado } from "../features/empresa/PanelProyectoDestacado"
import { calcularResumenTesoreria } from "../features/perspectiva/modelo"
import { usePerspectiva } from "../features/perspectiva/usePerspectiva"
import {
	fechaBreve,
	proximoVencimiento,
	rutaAdenda,
} from "../features/proyectos/modelo"
import { TarjetaProyecto } from "../features/proyectos/TarjetaProyecto"
import { useProyectos } from "../features/proyectos/useProyectos"
import { useAllProjectsMeta } from "../hooks/useProjectMeta"
import { formatUsdc } from "../lib/adenda-format"
import { botonPrimario, botonSecundario, panel } from "../styles/controles"

export default function OverviewEmpresaPage() {
	const { perfil, archivados } = usePerspectiva()
	const { consulta, configurado } = useProyectos()
	const { getMeta } = useAllProjectsMeta()
	const [proyectoFocoId, setProyectoFocoId] = useState<string>("")

	const todos = (consulta.data?.proyectos ?? []).filter(
		(item) => !archivados.includes(item.id.toString()),
	)
	const resumen = calcularResumenTesoreria(todos)
	const ahora = BigInt(Math.floor(Date.now() / 1000))
	const nombreProyecto = (pid: bigint) =>
		getMeta(pid)?.name || `Proyecto #${pid.toString()}`

	const cambiosPendientes = todos.filter((item) => Boolean(item.adenda))
	const lotesPagables = todos
		.map((item) => {
			const aprobados = item.tablero.nodes.filter(
				(n) => n.status === "Approved",
			)
			const total = aprobados.reduce((acc, n) => acc + n.amount, 0n)
			return { item, cantidad: aprobados.length, total }
		})
		.filter((x) => x.cantidad > 0)

	const proximo = todos.reduce<
		{ pid: bigint; fecha: bigint; nodoId: bigint } | undefined
	>((mejor, item) => {
		const nodo = proximoVencimiento(item, ahora)
		if (!nodo) return mejor
		if (!mejor || nodo.deadline < mejor.fecha) {
			return { pid: item.id, fecha: nodo.deadline, nodoId: nodo.id }
		}
		return mejor
	}, undefined)

	const foco =
		todos.find((item) => item.id.toString() === proyectoFocoId) ?? todos[0]

	return (
		<div className="grid gap-6 text-texto">
			<header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
				<div className="grid gap-1">
					<span className="font-etiqueta text-xs font-semibold tracking-wider text-texto-secundario uppercase">
						Overview Empresa
					</span>
					<h1 className="m-0 font-marca text-[clamp(1.85rem,3.5vw,2.5rem)] leading-tight font-medium">
						Hola, {perfil.nombre || "Equipo"} — {todos.length}{" "}
						{todos.length === 1 ? "proyecto" : "proyectos"}
					</h1>
					<p className="m-0 text-sm text-texto-secundario">
						Tus proyectos, dinero asegurado y pendientes en un vistazo.
					</p>
				</div>
				<div className="flex flex-wrap gap-2">
					<Link to="/tesoreria" className={botonSecundario}>
						Ver tesorería
					</Link>
					<Link to="/setup" className={botonPrimario}>
						+ Nuevo proyecto
					</Link>
				</div>
			</header>

			{!configurado && (
				<p
					role="status"
					className={`${panel} m-0 text-sm text-texto-secundario`}
				>
					Configura <code>PUBLIC_ADENDA_CONTRACT_ID</code> para cargar los
					proyectos desde Soroban.
				</p>
			)}

			{cambiosPendientes.length > 0 && (
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-panel bg-navegacion p-4 text-texto-inverso">
					<div className="grid gap-0.5">
						<span className="font-etiqueta text-[11px] font-bold tracking-wider text-accion uppercase">
							Atención inmediata
						</span>
						<p className="m-0 text-sm font-semibold">
							{cambiosPendientes.length}{" "}
							{cambiosPendientes.length === 1
								? "cambio esperando aprobación y fondeo"
								: "cambios esperando aprobación y fondeo"}{" "}
							· Por cobrar cliente:{" "}
							{formatUsdc(resumen.porCobrarCliente, { compact: true })}
						</p>
					</div>
					{cambiosPendientes[0]?.adenda && (
						<Link
							to={rutaAdenda(
								cambiosPendientes[0].id,
								cambiosPendientes[0].adenda.id,
							)}
							className={botonPrimario}
						>
							Revisar cambio →
						</Link>
					)}
				</div>
			)}

			<section
				className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
				aria-label="Indicadores globales"
			>
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] font-semibold text-texto-secundario uppercase">
						Asegurado total
					</span>
					<strong className="font-marca text-2xl font-medium">
						{formatUsdc(resumen.asegurado, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						de {formatUsdc(resumen.compromiso, { compact: true })} comprometido
					</span>
				</div>

				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] font-semibold text-texto-secundario uppercase">
						En revisión
					</span>
					<strong className="font-marca text-2xl font-medium">
						{resumen.enRevision}
					</strong>
					<span className="text-xs text-texto-secundario">
						entregables enviados o disputados
					</span>
				</div>

				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] font-semibold text-texto-secundario uppercase">
						Por cobrar cliente
					</span>
					<strong className="font-marca text-2xl font-medium">
						{formatUsdc(resumen.porCobrarCliente, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						en adendas activas sin fondear
					</span>
				</div>

				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] font-semibold text-texto-secundario uppercase">
						Próximo vencimiento
					</span>
					<strong className="font-marca text-xl font-medium">
						{proximo ? fechaBreve(proximo.fecha) : "Al día"}
					</strong>
					<span className="text-xs text-texto-secundario">
						{proximo
							? `${nombreProyecto(proximo.pid)} · #${proximo.nodoId.toString()}`
							: "Sin entregas pendientes"}
					</span>
				</div>
			</section>

			{foco && (
				<PanelProyectoDestacado
					foco={foco}
					todos={todos}
					nombreProyecto={nombreProyecto}
					onCambiarFoco={setProyectoFocoId}
				/>
			)}

			<div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
				<section className="grid gap-4" aria-labelledby="titulo-grid-proyectos">
					<div className="flex items-center justify-between gap-2">
						<h2
							id="titulo-grid-proyectos"
							className="m-0 font-marca text-xl font-bold"
						>
							Tus proyectos
						</h2>
						<Link
							to="/proyectos"
							className="text-sm font-semibold text-texto no-underline hover:underline"
						>
							Ver listado completo →
						</Link>
					</div>

					{consulta.isLoading && !todos.length ? (
						<p className={`${panel} m-0 text-sm text-texto-secundario`}>
							Cargando proyectos…
						</p>
					) : (
						<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
							{todos.map((item) => (
								<TarjetaProyecto
									key={item.id.toString()}
									item={item}
									nombre={nombreProyecto(item.id)}
									cliente={getMeta(item.id)?.client}
									ahora={ahora}
								/>
							))}
							<Link
								to="/registro"
								className="flex min-h-44 flex-col items-center justify-center gap-2 rounded-panel border border-dashed border-borde bg-superficie p-6 text-center text-texto no-underline hover:border-navegacion hover:bg-fondo"
							>
								<span className="grid size-10 place-items-center rounded-control bg-accion font-marca text-xl font-medium text-accion-texto">
									+
								</span>
								<strong className="font-marca text-base font-bold">
									¿Otro proyecto en mente?
								</strong>
								<span className="text-xs text-texto-secundario">
									Inicia el wizard guiado en 4 pasos
								</span>
							</Link>
						</div>
					)}
				</section>

				<aside className="grid h-fit gap-4">
					<section className={`${panel} grid gap-3`}>
						<h2 className="m-0 font-marca text-base font-bold">Pendientes</h2>
						{cambiosPendientes.length === 0 && lotesPagables.length === 0 ? (
							<p className="m-0 text-sm text-texto-secundario">
								Sin cambios ni lotes pendientes por ejecutar.
							</p>
						) : (
							<ul className="m-0 grid list-none gap-2 p-0 text-sm">
								{cambiosPendientes.map((item) =>
									item.adenda ? (
										<li
											key={`ad-${item.id.toString()}`}
											className="flex items-center justify-between gap-2 rounded-control border border-borde bg-fondo p-2.5"
										>
											<span className="min-w-0 truncate font-medium">
												Cambio #{item.adenda.id.toString()} ·{" "}
												{nombreProyecto(item.id)}
											</span>
											<Link
												to={rutaAdenda(item.id, item.adenda.id)}
												className="shrink-0 text-xs font-semibold text-texto hover:underline"
											>
												Revisar
											</Link>
										</li>
									) : null,
								)}
								{lotesPagables.map(({ item, cantidad, total }) => (
									<li
										key={`lote-${item.id.toString()}`}
										className="flex items-center justify-between gap-2 rounded-control border border-borde bg-fondo p-2.5"
									>
										<span className="min-w-0 truncate font-medium">
											Pagar lote ({cantidad}) ·{" "}
											{formatUsdc(total, { compact: true })}
										</span>
										<Link
											to={`/p/${item.id.toString()}/dinero`}
											className="shrink-0 text-xs font-semibold text-texto hover:underline"
										>
											Pagar
										</Link>
									</li>
								))}
							</ul>
						)}
					</section>

					<section className={`${panel} grid gap-3`}>
						<div className="flex items-center justify-between">
							<h2 className="m-0 font-marca text-base font-bold">
								Accesos rápidos
							</h2>
						</div>
						<div className="grid gap-2">
							<Link to="/tesoreria" className={`${botonSecundario} w-full`}>
								Tesorería global
							</Link>
							<Link to="/squads" className={`${botonSecundario} w-full`}>
								Directorio de Squads
							</Link>
							<Link to="/configuracion" className={`${botonSecundario} w-full`}>
								Configuración de cuenta
							</Link>
						</div>
					</section>
				</aside>
			</div>
		</div>
	)
}
