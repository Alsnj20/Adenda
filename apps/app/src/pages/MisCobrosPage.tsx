import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { PanelRetiroOffRamp } from "../features/empresa/PanelRetiroOffRamp"
import {
	type EstadoRetiroDemo,
	ETIQUETA_ESTADO_RETIRO,
} from "../features/empresa/retiroDemo"
import { usePerspectiva } from "../features/perspectiva/usePerspectiva"
import { useSubcontratista } from "../features/subcontratista/useSubcontratista"
import { getApiBaseUrl } from "../lib/adenda-api"
import { formatUsdc, parseUsdc, shortAddr } from "../lib/adenda-format"
import { botonPrimario, botonSecundario, panel } from "../styles/controles"

interface RetiroDemoResumen {
	id: string
	assetCode: string
	amount: string
	status: EstadoRetiroDemo
	anchorTransactionId: string | null
}

export default function MisCobrosPage() {
	const sub = useSubcontratista()
	const { retirosLocales } = usePerspectiva()

	const porCobrar = sub.entregables.filter((i) => i.nodo.status === "Approved")
	const enRevision = sub.entregables.filter(
		(i) => i.nodo.status === "Delivered" || i.nodo.status === "Disputed",
	)
	const recibidos = sub.entregables.filter((i) => i.nodo.status === "Released")

	const totalPorCobrar = porCobrar.reduce((acc, i) => acc + i.nodo.amount, 0n)
	const totalEnRevision = enRevision.reduce((acc, i) => acc + i.nodo.amount, 0n)
	const totalRecibido = recibidos.reduce((acc, i) => acc + i.nodo.amount, 0n)
	const retirosProveedor = retirosLocales.filter(
		(r) => r.rol === "subcontratista",
	)
	const [retirosDemo, setRetirosDemo] = useState<RetiroDemoResumen[]>([])

	useEffect(() => {
		let activo = true
		fetch(`${getApiBaseUrl()}/api/withdrawals`, { credentials: "include" })
			.then((res) =>
				res.ok ? (res.json() as Promise<{ withdrawals?: unknown }>) : null,
			)
			.then((cuerpo) => {
				if (activo && cuerpo && Array.isArray(cuerpo.withdrawals)) {
					setRetirosDemo(cuerpo.withdrawals as RetiroDemoResumen[])
				}
			})
			.catch(() => {})
		return () => {
			activo = false
		}
	}, [])

	return (
		<div className="grid gap-6 text-texto">
			<header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
				<div>
					<span className="font-etiqueta text-xs font-semibold tracking-wider text-texto-secundario uppercase">
						Subcontratista · Liquidación
					</span>
					<h1 className="m-0 font-marca text-[clamp(1.85rem,3.5vw,2.5rem)] leading-tight font-medium">
						Mis cobros
					</h1>
					<p className="m-0 mt-1 text-sm text-texto-secundario">
						Lo aprobado ya está asegurado: libera el pago a tu wallet con{" "}
						<code>release_batch</code> o retíralo a fiat con el flujo demo del
						anchor (SEP-24, testnet).
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{sub.proveedoresDisponibles.length > 1 && (
						<select
							aria-label="Seleccionar proveedor"
							className="min-h-11 rounded-control border border-borde bg-superficie px-3 py-2 font-etiqueta text-xs text-texto"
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
					<Link to="/subcontratista" className={botonSecundario}>
						Volver al resumen
					</Link>
				</div>
			</header>

			<section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						Por cobrar
					</span>
					<strong className="font-marca text-2xl font-medium text-exito-texto">
						{formatUsdc(totalPorCobrar, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						{porCobrar.length} aprobados listos para liberar
					</span>
				</div>
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						En revisión
					</span>
					<strong className="font-marca text-2xl font-medium">
						{formatUsdc(totalEnRevision, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						{enRevision.length} esperando aprobación / 7d
					</span>
				</div>
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						Recibido
					</span>
					<strong className="font-marca text-2xl font-medium">
						{formatUsdc(totalRecibido, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						{recibidos.length} pagados en USDC ·{" "}
						<a href="#retiro-anchor" className="font-semibold hover:underline">
							Retirar a fiat (demo)
						</a>
					</span>
				</div>
			</section>

			<div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
				<div className="grid gap-6">
					<section className={`${panel} grid gap-3`}>
						<h2 className="m-0 font-marca text-lg font-bold">
							Disponibles para cobrar on-chain
						</h2>
						{porCobrar.length === 0 ? (
							<p className="m-0 text-sm text-texto-secundario">
								No hay entregables en estado Aprobado pendientes de cobro.
							</p>
						) : (
							<div className="grid gap-2">
								{porCobrar.map((item) => {
									const clave = `release-${item.proyectoId.toString()}-${item.nodo.id.toString()}`
									return (
										<div
											key={clave}
											className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-borde bg-fondo px-3 py-3"
										>
											<div>
												<strong className="block text-sm">
													{item.proyectoNombre} · Entregable #
													{item.nodo.id.toString()}
												</strong>
												<span className="font-etiqueta text-xs text-texto-secundario">
													{formatUsdc(item.nodo.amount)} USDC (aplica fee_bps al
													liberar)
												</span>
											</div>
											<button
												type="button"
												className={`${botonPrimario} cursor-pointer disabled:opacity-55`}
												disabled={!sub.address || sub.accionEnCurso === clave}
												onClick={() =>
													void sub.cobrarNodo(item.proyectoId, item.nodo.id)
												}
											>
												{sub.accionEnCurso === clave
													? "Liberando…"
													: "Cobrar en wallet"}
											</button>
										</div>
									)
								})}
							</div>
						)}
					</section>

					<section className={`${panel} grid gap-3`}>
						<h2 className="m-0 font-marca text-lg font-bold">
							Historial de cobros y retiros
						</h2>
						{recibidos.length === 0 &&
						retirosProveedor.length === 0 &&
						retirosDemo.length === 0 ? (
							<p className="m-0 text-sm text-texto-secundario">
								Sin cobros liberados ni retiros registrados.
							</p>
						) : (
							<ul className="m-0 grid list-none gap-2 p-0 text-sm">
								{recibidos.map((item) => (
									<li
										key={`rec-${item.proyectoId.toString()}-${item.nodo.id.toString()}`}
										className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-borde bg-fondo px-3 py-2.5"
									>
										<span>
											<strong>
												{item.proyectoNombre} · #{item.nodo.id.toString()}
											</strong>{" "}
											<span className="text-xs text-exito-texto">✓ Pagado</span>
										</span>
										<strong className="font-etiqueta text-exito-texto">
											+{formatUsdc(item.nodo.amount, { compact: true })}
										</strong>
									</li>
								))}
								{retirosProveedor.map((ret) => (
									<li
										key={ret.id}
										className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-borde bg-fondo px-3 py-2.5"
									>
										<span>
											<strong>Retiro local</strong> · {ret.destinoEtiqueta}
										</span>
										<strong className="font-etiqueta">
											-{formatUsdc(BigInt(ret.montoStroops), { compact: true })}
										</strong>
									</li>
								))}
								{retirosDemo.map((ret) => (
									<li
										key={ret.id}
										className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-borde bg-fondo px-3 py-2.5"
									>
										<span>
											<strong>Retiro demo SEP-24</strong> · {ret.assetCode}
											{ret.anchorTransactionId
												? ` · ${ret.anchorTransactionId.slice(0, 12)}…`
												: ""}
										</span>
										<span className="flex items-center gap-2">
											<span className="rounded-control bg-revision-fondo px-2 py-0.5 font-etiqueta text-[11px] text-revision-texto">
												{ETIQUETA_ESTADO_RETIRO[ret.status]}
											</span>
											<strong className="font-etiqueta">
												-{formatUsdc(parseUsdc(ret.amount), { compact: true })}
											</strong>
										</span>
									</li>
								))}
							</ul>
						)}
					</section>
				</div>

				<PanelRetiroOffRamp rol="subcontratista" montoInicial="2500" />
			</div>
		</div>
	)
}
