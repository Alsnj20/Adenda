import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Link, useParams } from "react-router-dom"
import { RoleBadge } from "../components/RoleBadge"
import { SubnavProyecto } from "../features/tablero/SubnavProyecto"
import { useTableroProyecto } from "../features/tablero/useTableroProyecto"
import { fetchProjectDeposits } from "../lib/adenda-api"
import { parseAdendaError } from "../lib/adenda-errors"
import { formatUsdc, shortAddr } from "../lib/adenda-format"
import { botonPrimario, botonSecundario, panel } from "../styles/controles"

export default function DineroProyectoPage() {
	const { pid: pidParam } = useParams<{ pid: string }>()
	const t = useTableroProyecto(pidParam)
	const [seleccionados, setSeleccionados] = useState<string[]>([])

	const depositosQuery = useQuery({
		queryKey: ["adenda", "deposits", t.pid?.toString() ?? "invalid"],
		enabled: t.pid != null,
		queryFn: () => fetchProjectDeposits(Number(t.pid)),
	})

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
				Cargando movimientos financieros del proyecto #{t.pid.toString()}…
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

	const nodos = t.dashboard.nodes.filter((n) => n.status !== "Cancelled")
	const aprobados = nodos.filter((n) => n.status === "Approved")
	const pagado = nodos
		.filter((n) => n.status === "Released")
		.reduce((acc, n) => acc + n.amount, 0n)
	const pendientePagar = aprobados.reduce((acc, n) => acc + n.amount, 0n)
	const porCobrarCliente = t.amendments
		.filter((a) => !a.executed)
		.reduce((acc, a) => {
			const diff = a.required_funding - a.funded_so_far
			return diff > 0n ? acc + diff : acc
		}, 0n)
	const depositos = depositosQuery.data ?? []

	const idsALiberar =
		seleccionados.length > 0
			? aprobados
					.filter((n) => seleccionados.includes(n.id.toString()))
					.map((n) => n.id)
			: aprobados.map((n) => n.id)

	function alternarNodo(id: string) {
		setSeleccionados((prev) =>
			prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
		)
	}

	return (
		<div className="grid gap-6 text-texto">
			<header className="grid gap-3">
				<SubnavProyecto pid={t.pid} actual="dinero" />

				<div className="flex flex-wrap items-center gap-2">
					<h1 className="m-0 font-marca text-[clamp(1.75rem,3vw,2.25rem)] font-medium">
						Dinero · {t.projectMeta?.name || `Proyecto #${t.pid.toString()}`}
					</h1>
					<RoleBadge role={t.role} />
				</div>
				<p className="m-0 text-sm text-texto-secundario">
					Solicitudes listas para liberar, pagos en lote (
					<code>release_batch</code>) y depósitos Bell registrados.
				</p>
			</header>

			<section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] font-semibold text-texto-secundario uppercase">
						Asegurado
					</span>
					<strong className="font-marca text-2xl font-medium">
						{formatUsdc(t.dashboard.funded, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						Bóveda asignada:{" "}
						{formatUsdc(t.vaultBalance ?? t.dashboard.funded, {
							compact: true,
						})}
					</span>
				</div>

				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] font-semibold text-texto-secundario uppercase">
						Pagado
					</span>
					<strong className="font-marca text-2xl font-medium text-exito-texto">
						{formatUsdc(pagado, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						Comisión plataforma:{" "}
						{t.contractConfig
							? `${(t.contractConfig.fee_bps / 100).toFixed(2)}%`
							: "0.30%"}
					</span>
				</div>

				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] font-semibold text-texto-secundario uppercase">
						Pendiente de pagar
					</span>
					<strong className="font-marca text-2xl font-medium">
						{formatUsdc(pendientePagar, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						{aprobados.length}{" "}
						{aprobados.length === 1
							? "entregable aprobado"
							: "entregables aprobados"}
					</span>
				</div>

				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] font-semibold text-texto-secundario uppercase">
						Por cobrar del cliente
					</span>
					<strong className="font-marca text-2xl font-medium">
						{formatUsdc(porCobrarCliente, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						Saldo en adendas activas
					</span>
				</div>
			</section>

			<section className={`${panel} grid gap-4`}>
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div>
						<h2 className="m-0 font-marca text-lg font-bold">
							Pagos listos para liberar ({aprobados.length})
						</h2>
						<p className="m-0 text-xs text-texto-secundario">
							Selecciona uno o varios entregables aprobados para ejecutar{" "}
							<code>release_batch</code> en una sola transacción.
						</p>
					</div>
					{aprobados.length > 0 && (
						<button
							type="button"
							className={`${botonPrimario} cursor-pointer disabled:opacity-55`}
							disabled={Boolean(t.busyAction)}
							onClick={() => void t.handleReleaseBatch(idsALiberar)}
						>
							{t.busyAction === "release-batch"
								? "Liberando lote…"
								: `Pagar lote (${idsALiberar.length})`}
						</button>
					)}
				</div>

				{aprobados.length === 0 ? (
					<p className="m-0 text-sm text-texto-secundario">
						No hay entregables en estado Aprobado pendientes de liberación.
					</p>
				) : (
					<div className="grid gap-2">
						{aprobados.map((nodo) => {
							const idStr = nodo.id.toString()
							const marcado = seleccionados.includes(idStr)
							return (
								<div
									key={idStr}
									className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-borde bg-fondo px-3 py-3"
								>
									<label className="flex cursor-pointer items-center gap-3">
										<input
											type="checkbox"
											checked={marcado}
											onChange={() => alternarNodo(idStr)}
										/>
										<span>
											<strong className="block text-sm">
												Entregable #{idStr}
											</strong>
											<span className="font-etiqueta text-xs text-texto-secundario">
												Proveedor {shortAddr(nodo.payee)}
											</span>
										</span>
									</label>
									<div className="flex items-center gap-3">
										<strong className="font-etiqueta text-sm">
											{formatUsdc(nodo.amount)}
										</strong>
										<button
											type="button"
											className={`${botonSecundario} cursor-pointer`}
											disabled={Boolean(t.busyAction)}
											onClick={() => void t.handleReleaseBatch([nodo.id])}
										>
											Pagar
										</button>
									</div>
								</div>
							)
						})}
					</div>
				)}
			</section>

			<section className={`${panel} grid gap-3`}>
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h2 className="m-0 font-marca text-lg font-bold">
						Depósitos Bell y movimientos
					</h2>
					<button
						type="button"
						className={`${botonSecundario} cursor-pointer`}
						onClick={() => void t.handleDownloadPdf()}
					>
						Descargar comprobante PDF
					</button>
				</div>

				{depositos.length === 0 &&
				nodos.filter((n) => n.status === "Released").length === 0 ? (
					<p className="m-0 text-sm text-texto-secundario">
						Aún no hay depósitos Bell indexados en PostgreSQL ni pagos liberados
						en este proyecto.
					</p>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full border-collapse text-left text-sm">
							<thead>
								<tr className="border-0 border-b border-solid border-borde text-xs text-texto-secundario">
									<th className="py-2 pr-3 font-semibold">Tipo</th>
									<th className="py-2 pr-3 font-semibold">Referencia</th>
									<th className="py-2 pr-3 font-semibold">Participante</th>
									<th className="py-2 pr-3 font-semibold">Estado</th>
									<th className="py-2 text-right font-semibold">Monto</th>
								</tr>
							</thead>
							<tbody>
								{depositos.map((dep, idx) => (
									<tr
										key={dep.txHash || `dep-${idx}`}
										className="border-0 border-b border-solid border-borde/60"
									>
										<td className="py-2.5 pr-3 font-semibold">
											Depósito Bell{" "}
											{dep.aid ? `· Adenda #${dep.aid}` : "· Génesis"}
										</td>
										<td className="py-2.5 pr-3 font-etiqueta text-xs">
											{shortAddr(dep.txHash)}
										</td>
										<td className="py-2.5 pr-3 font-etiqueta text-xs">
											{shortAddr(dep.sender)}
										</td>
										<td className="py-2.5 pr-3 text-xs">{dep.status}</td>
										<td className="py-2.5 text-right font-etiqueta font-semibold text-exito-texto">
											+{formatUsdc(BigInt(dep.amountStroops || "0"))}
										</td>
									</tr>
								))}
								{nodos
									.filter((n) => n.status === "Released")
									.map((nodo) => (
										<tr
											key={`rel-${nodo.id.toString()}`}
											className="border-0 border-b border-solid border-borde/60"
										>
											<td className="py-2.5 pr-3 font-semibold">
												Pago liberado · Entregable #{nodo.id.toString()}
											</td>
											<td className="py-2.5 pr-3 font-etiqueta text-xs">
												release_batch
											</td>
											<td className="py-2.5 pr-3 font-etiqueta text-xs">
												{shortAddr(nodo.payee)}
											</td>
											<td className="py-2.5 pr-3 text-xs">Pagado</td>
											<td className="py-2.5 text-right font-etiqueta font-semibold">
												-{formatUsdc(nodo.amount)}
											</td>
										</tr>
									))}
							</tbody>
						</table>
					</div>
				)}
			</section>
		</div>
	)
}
