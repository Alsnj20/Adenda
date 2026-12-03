import { Link } from "react-router-dom"
import { type NodeView } from "../../lib/adenda-client"
import { formatDeadline, formatUsdc, shortAddr } from "../../lib/adenda-format"
import { type NodeMeta } from "../../lib/adenda-meta"
import { botonPrimario, panel } from "../../styles/controles"

export function TablaEntregablesCliente({
	pid,
	nodos,
	presupuesto,
	puedeAprobarRol,
	ocupado,
	getNodeMeta,
	onAprobar,
}: {
	pid: bigint
	nodos: NodeView[]
	presupuesto: bigint
	puedeAprobarRol: boolean
	ocupado: boolean
	getNodeMeta: (nid: bigint) => NodeMeta | null | undefined
	onAprobar: (nodo: NodeView) => void
}) {
	const pagado = nodos
		.filter((n) => n.status === "Released")
		.reduce((acc, n) => acc + n.amount, 0n)
	const listos = nodos.filter(
		(n) => n.status === "Approved" || n.status === "Released",
	).length

	return (
		<section className="grid gap-4">
			<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						Pagado
					</span>
					<strong className="font-marca text-xl font-medium text-exito-texto">
						{formatUsdc(pagado, { compact: true })} de{" "}
						{formatUsdc(presupuesto, { compact: true })}
					</strong>
				</div>
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						Por entregar
					</span>
					<strong className="font-marca text-xl font-medium">
						{nodos.length - listos}
					</strong>
				</div>
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						Listos
					</span>
					<strong className="font-marca text-xl font-medium">
						{listos}
					</strong>
				</div>
			</div>

			<div className={`${panel} overflow-x-auto`}>
				<table className="w-full border-collapse text-left text-sm">
					<thead>
						<tr className="border-0 border-b border-solid border-borde text-xs text-texto-secundario">
							<th className="py-2 pr-3">Entregable</th>
							<th className="py-2 pr-3">Encargado</th>
							<th className="py-2 pr-3">Estado</th>
							<th className="py-2 pr-3">Fecha</th>
							<th className="py-2 text-right">Acción</th>
						</tr>
					</thead>
					<tbody>
						{nodos.map((nodo) => {
							const meta = getNodeMeta(nodo.id)
							const puedeAprobar =
								puedeAprobarRol &&
								(nodo.status === "Funded" || nodo.status === "Delivered") &&
								!nodo.blocked
							return (
								<tr
									key={nodo.id.toString()}
									className="border-0 border-b border-solid border-borde/60"
								>
									<td className="py-2.5 pr-3">
										<strong>
											{meta?.title || `Entregable #${nodo.id.toString()}`}
										</strong>
										<span className="ml-2 font-etiqueta text-xs text-texto-secundario">
											{formatUsdc(nodo.amount, { compact: true })}
										</span>
									</td>
									<td className="py-2.5 pr-3 font-etiqueta text-xs">
										{shortAddr(nodo.payee)}
									</td>
									<td className="py-2.5 pr-3 text-xs font-semibold">
										{nodo.status}
									</td>
									<td className="py-2.5 pr-3 text-xs text-texto-secundario">
										{formatDeadline(nodo.deadline)}
									</td>
									<td className="py-2.5 text-right">
										{puedeAprobar ? (
											<button
												type="button"
												className={`${botonPrimario} cursor-pointer`}
												disabled={ocupado}
												onClick={() => onAprobar(nodo)}
											>
												Aprobar
											</button>
										) : (
											<Link
												to={`/p/${pid.toString()}`}
												className="text-xs font-semibold text-texto hover:underline"
											>
												Ver
											</Link>
										)}
									</td>
								</tr>
							)
						})}
					</tbody>
				</table>
			</div>
		</section>
	)
}
