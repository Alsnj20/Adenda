import { Link } from "react-router-dom"
import { usePerspectiva } from "../features/perspectiva/usePerspectiva"
import { useSubcontratista } from "../features/subcontratista/useSubcontratista"
import { formatDeadline, formatUsdc, shortAddr } from "../lib/adenda-format"
import { botonPrimario, panel } from "../styles/controles"

export default function OverviewSubcontratistaPage() {
	const { perfil } = usePerspectiva()
	const sub = useSubcontratista()

	const asegurado = sub.entregables.reduce(
		(acc, item) => acc + item.nodo.funded_amount,
		0n,
	)
	const porCobrar = sub.entregables
		.filter((item) => item.nodo.status === "Approved")
		.reduce((acc, item) => acc + item.nodo.amount, 0n)
	const solicitado = sub.entregables
		.filter((item) => item.nodo.status === "Delivered")
		.reduce((acc, item) => acc + item.nodo.amount, 0n)
	const recibido = sub.entregables
		.filter((item) => item.nodo.status === "Released")
		.reduce((acc, item) => acc + item.nodo.amount, 0n)
	const listosParaCobro = sub.entregables.filter(
		(item) => item.nodo.status === "Approved",
	)
	const vencimientos = [...sub.entregables]
		.filter((item) => item.nodo.status !== "Released")
		.sort((a, b) => Number(a.nodo.deadline - b.nodo.deadline))
		.slice(0, 5)

	return (
		<div className="grid gap-6 text-texto">
			<header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
				<div className="grid gap-0.5">
					<h1 className="m-0 font-marca text-3xl font-normal">
						Hola, {perfil.nombre || "Proveedor"}
					</h1>
					<p className="m-0 font-etiqueta text-xs text-texto-secundario">
						{sub.proveedorActivo
							? `Proveedor ${shortAddr(sub.proveedorActivo)}`
							: "Sin wallet vinculada"}
					</p>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{sub.proveedoresDisponibles.length > 1 && (
						<select
							aria-label="Cambiar proveedor a inspeccionar"
							className="min-h-10 border border-borde bg-superficie px-3 py-1.5 font-etiqueta text-xs text-texto"
							value={sub.proveedorActivo}
							onChange={(e) => sub.setProveedorElegido(e.target.value)}
						>
							{sub.proveedoresDisponibles.map((dir) => (
								<option key={dir} value={dir}>
									Proveedor {shortAddr(dir)}
								</option>
							))}
						</select>
					)}
					{listosParaCobro.length > 0 && (
						<>
							<span className="inline-flex min-h-10 items-center gap-2 bg-exito-fondo px-3 py-2 text-xs text-exito-texto">
								<span
									className="size-2 rounded-full bg-progreso"
									aria-hidden="true"
								/>
								Tu entrega está asegurada — puedes cobrar
							</span>
							<Link to="/subcontratista/cobros" className={botonPrimario}>
								Solicitar pago
							</Link>
						</>
					)}
				</div>
			</header>

			<section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-xs text-texto-secundario">
						Mis entregables
					</span>
					<strong className="font-marca text-3xl font-normal">
						{sub.entregables.length}
					</strong>
					<span className="text-xs text-texto-secundario">
						{listosParaCobro.length} listos para cobrar
					</span>
				</div>
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-xs text-texto-secundario">
						Asegurado para ti
					</span>
					<strong className="font-marca text-3xl font-normal">
						{formatUsdc(asegurado, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						fondos en bóveda
					</span>
				</div>
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-xs text-texto-secundario">
						Por cobrar
					</span>
					<strong className="font-marca text-3xl font-normal">
						{formatUsdc(porCobrar, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						aprobados disponibles
					</span>
				</div>
			</section>

			<div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
				<section className={`${panel} grid content-start gap-4`}>
					<div className="flex items-center justify-between gap-2">
						<h2 className="m-0 font-marca text-lg font-normal">
							Mis entregables
						</h2>
						<Link
							to="/subcontratista/entregables"
							className="text-xs font-medium text-texto no-underline hover:underline"
						>
							Subir evidencia →
						</Link>
					</div>
					{sub.entregables.length === 0 ? (
						<p className="m-0 text-sm text-texto-secundario">
							No hay entregables asignados a esta dirección todavía.
						</p>
					) : (
						<div className="grid divide-y divide-borde">
							{sub.entregables.map((item) => (
								<div
									key={`${item.proyectoId.toString()}-${item.nodo.id.toString()}`}
									className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0 text-sm"
								>
									<div>
										<p className="m-0 font-medium">
											{item.proyectoNombre} · #{item.nodo.id.toString()}
										</p>
										<p className="m-0 font-etiqueta text-xs text-texto-secundario">
											{formatUsdc(item.nodo.amount, { compact: true })}
										</p>
									</div>
									<span
										className={`px-2 py-0.5 text-xs ${
											item.nodo.status === "Approved" ||
											item.nodo.status === "Released"
												? "bg-exito-fondo text-exito-texto"
												: item.nodo.status === "Funded"
													? "bg-revision-fondo text-revision-texto"
													: "bg-fondo text-texto-secundario"
										}`}
									>
										{item.nodo.status === "Approved"
											? "Lista"
											: item.nodo.status}
									</span>
								</div>
							))}
						</div>
					)}
				</section>

				<section className={`${panel} grid content-start gap-4`}>
					<div>
						<h2 className="m-0 font-marca text-lg font-normal">
							Próximos vencimientos
						</h2>
						<p className="m-0 mt-0.5 text-xs text-texto-secundario">
							ordenados por fecha
						</p>
					</div>
					{vencimientos.length === 0 ? (
						<p className="m-0 text-xs text-texto-secundario">
							Sin fechas pendientes.
						</p>
					) : (
						<ul className="m-0 grid list-none gap-2.5 p-0 text-xs">
							{vencimientos.map((item) => (
								<li
									key={`v-${item.proyectoId.toString()}-${item.nodo.id.toString()}`}
									className="flex flex-wrap items-center justify-between gap-2"
								>
									<span className="font-etiqueta text-texto-secundario">
										{formatDeadline(item.nodo.deadline)}
									</span>
									<span className="flex-1 truncate font-medium text-texto">
										{item.proyectoNombre} · #{item.nodo.id.toString()}
									</span>
									<span
										className={`px-2 py-0.5 ${
											item.nodo.status === "Approved"
												? "bg-info-fondo text-info-texto"
												: "bg-revision-fondo text-revision-texto"
										}`}
									>
										{item.nodo.status === "Approved"
											? "Por cobrar"
											: "En curso"}
									</span>
								</li>
							))}
						</ul>
					)}
				</section>

				<section className={`${panel} grid gap-3`}>
					<div>
						<h2 className="m-0 font-marca text-lg font-normal">Mis cobros</h2>
						<p className="m-0 mt-0.5 font-etiqueta text-xs text-texto-secundario">
							billetera{" "}
							{sub.proveedorActivo ? shortAddr(sub.proveedorActivo) : "—"}
						</p>
					</div>
					<div className="grid gap-2 text-sm">
						<div className="flex items-center justify-between">
							<span className="text-texto-secundario">Por cobrar</span>
							<span className="font-etiqueta">
								{formatUsdc(porCobrar, { compact: true })}
							</span>
						</div>
						<div className="flex items-center justify-between">
							<span className="text-texto-secundario">En revisión</span>
							<span className="flex items-center gap-2 font-etiqueta">
								{formatUsdc(solicitado, { compact: true })}
								{solicitado > 0n && (
									<span className="bg-revision-fondo px-2 py-0.5 font-app text-xs text-revision-texto">
										Solicitado
									</span>
								)}
							</span>
						</div>
						<div className="flex items-center justify-between">
							<span className="text-texto-secundario">Recibido</span>
							<span className="font-etiqueta">
								{formatUsdc(recibido, { compact: true })}
							</span>
						</div>
					</div>
					<div>
						<Link
							to="/subcontratista/cobros"
							className="text-xs font-medium text-texto no-underline hover:underline"
						>
							Ir a retirar / cobrar →
						</Link>
					</div>
				</section>

				<section className={`${panel} grid content-start gap-3`}>
					<h2 className="m-0 font-marca text-lg font-normal">Mi actividad</h2>
					<ul className="m-0 grid list-none gap-2.5 p-0 font-etiqueta text-xs text-texto-secundario">
						{sub.entregables.slice(0, 4).map((item) => (
							<li
								key={`act-${item.proyectoId.toString()}-${item.nodo.id.toString()}`}
								className="flex items-center gap-2"
							>
								<span className="size-2 rounded-full bg-accion" />
								{item.proyectoNombre} #{item.nodo.id.toString()} ·{" "}
								{item.nodo.status} ·{" "}
								{formatUsdc(item.nodo.amount, { compact: true })}
							</li>
						))}
					</ul>
				</section>
			</div>
		</div>
	)
}
