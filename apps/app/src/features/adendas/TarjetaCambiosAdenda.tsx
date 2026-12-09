import type { Amendment, ProjectDashboard } from "../../lib/adenda-client"
import { formatDeadline, formatUsdc, shortAddr } from "../../lib/adenda-format"
import { getNodeMeta } from "../../lib/adenda-meta"
import { panel } from "../../styles/controles"

interface Props {
	projectId: bigint
	dashboard: ProjectDashboard
	amendment: Amendment
}

export function TarjetaCambiosAdenda({
	projectId,
	dashboard,
	amendment,
}: Props) {
	const getNodeName = (nid: bigint): string => {
		const meta = getNodeMeta(projectId, nid)
		return meta?.title
			? `#${nid.toString()} · ${meta.title}`
			: `Nodo #${nid.toString()}`
	}

	const cambios = amendment.changes.map((change, idx) => {
		const target = change.target
		const isModify = target != null
		const existingNode =
			target != null ? dashboard.nodes.find((n) => n.id === target) : undefined
		const delta =
			change.amount != null && existingNode && !amendment.executed
				? change.amount - existingNode.amount
				: null

		return {
			key: idx,
			isModify,
			nombre:
				target != null ? getNodeName(target) : `Nuevo entregable #${idx + 1}`,
			existingNode,
			change,
			delta,
		}
	})

	return (
		<section className={`${panel} grid min-w-0 gap-4 md:p-6`}>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 className="m-0 font-marca text-lg font-bold text-texto">
						Cambios propuestos ({amendment.changes.length})
					</h2>
					<p className="mt-1 mb-0 text-sm text-texto-secundario">
						Resumen de alcance, montos y fechas incluidos en esta adenda.
					</p>
				</div>
				<span className="rounded-control bg-fondo px-3 py-1.5 text-sm text-texto-secundario tabular-nums">
					Fondeo adicional requerido:{" "}
					<strong className="font-marca text-texto">
						{formatUsdc(amendment.required_funding)}
					</strong>
				</span>
			</div>

			{/* Mobile cards (< md) */}
			<div className="grid gap-3 md:hidden">
				{cambios.map(
					({ key, isModify, nombre, existingNode, change, delta }) => (
						<article
							key={key}
							className="grid gap-2 rounded-panel border border-borde bg-fondo p-4 text-sm"
						>
							<div className="flex flex-wrap items-center justify-between gap-2">
								<strong className="font-marca text-base text-texto">
									{nombre}
								</strong>
								<span
									className={`rounded-control px-2.5 py-0.5 text-xs font-semibold ${
										isModify
											? "bg-revision-fondo text-revision-texto"
											: "bg-exito-fondo text-exito-texto"
									}`}
								>
									{isModify ? "Modificación" : "Nuevo nodo"}
								</span>
							</div>

							{change.amount != null && (
								<p className="m-0 text-texto-secundario tabular-nums">
									Monto:{" "}
									<strong className="text-texto">
										{existingNode && !amendment.executed
											? `${formatUsdc(existingNode.amount, { compact: true })} → `
											: ""}
										{formatUsdc(change.amount)}
									</strong>
									{delta != null && delta !== 0n && (
										<span className="ms-2 rounded-control bg-superficie px-1.5 py-0.5 text-xs font-semibold text-texto">
											{delta > 0n ? "+" : ""}
											{formatUsdc(delta, { compact: true })}
										</span>
									)}
								</p>
							)}
							{change.deadline != null && (
								<p className="m-0 text-texto-secundario">
									Fecha límite:{" "}
									<strong className="text-texto">
										{formatDeadline(change.deadline)}
									</strong>
								</p>
							)}
							{change.payee != null && (
								<p className="m-0 text-texto-secundario">
									Proveedor:{" "}
									<code className="font-etiqueta text-xs text-texto">
										{shortAddr(change.payee)}
									</code>
								</p>
							)}
							{change.dependencies != null && (
								<p className="m-0 text-texto-secundario">
									Dependencias:{" "}
									{change.dependencies.length === 0
										? "Ninguna"
										: change.dependencies
												.map((d) => `#${d.toString()}`)
												.join(", ")}
								</p>
							)}
						</article>
					),
				)}
			</div>

			{/* Desktop table (>= md) */}
			<div className="hidden overflow-x-auto md:block">
				<table className="w-full border-collapse text-left text-sm">
					<thead>
						<tr className="border-b border-borde font-etiqueta text-xs text-texto-secundario uppercase">
							<th scope="col" className="py-2.5 pr-3">
								Entregable
							</th>
							<th scope="col" className="py-2.5 pr-3">
								Tipo
							</th>
							<th scope="col" className="py-2.5 pr-3">
								Monto
							</th>
							<th scope="col" className="py-2.5 pr-3">
								Fecha límite
							</th>
							<th scope="col" className="py-2.5">
								Detalles
							</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-borde">
						{cambios.map(
							({ key, isModify, nombre, existingNode, change, delta }) => (
								<tr key={key}>
									<td className="py-3 pr-3 font-semibold text-texto">
										{nombre}
									</td>
									<td className="py-3 pr-3 whitespace-nowrap">
										<span
											className={`rounded-control px-2.5 py-1 text-xs font-semibold ${
												isModify
													? "bg-revision-fondo text-revision-texto"
													: "bg-exito-fondo text-exito-texto"
											}`}
										>
											{isModify ? "Modificación" : "Nuevo nodo"}
										</span>
									</td>
									<td className="py-3 pr-3 whitespace-nowrap tabular-nums">
										{change.amount != null ? (
											<span className="inline-flex flex-wrap items-center gap-1.5">
												<strong className="text-texto">
													{existingNode && !amendment.executed
														? `${formatUsdc(existingNode.amount, { compact: true })} → `
														: ""}
													{formatUsdc(change.amount)}
												</strong>
												{delta != null && delta !== 0n && (
													<span className="rounded-control bg-fondo px-2 py-0.5 text-xs font-semibold text-texto">
														{delta > 0n ? "+" : ""}
														{formatUsdc(delta, { compact: true })}
													</span>
												)}
											</span>
										) : (
											<span className="text-texto-secundario">Sin cambio</span>
										)}
									</td>
									<td className="py-3 pr-3 whitespace-nowrap text-texto-secundario">
										{change.deadline != null
											? formatDeadline(change.deadline)
											: "Sin cambio"}
									</td>
									<td className="py-3 text-xs text-texto-secundario">
										{change.payee && (
											<div>
												Proveedor:{" "}
												<code className="font-etiqueta text-texto">
													{shortAddr(change.payee)}
												</code>
											</div>
										)}
										{change.dependencies != null && (
											<div>
												Deps:{" "}
												{change.dependencies.length === 0
													? "Ninguna"
													: change.dependencies
															.map((d) => `#${d.toString()}`)
															.join(", ")}
											</div>
										)}
										{!change.payee && change.dependencies == null && "—"}
									</td>
								</tr>
							),
						)}
					</tbody>
				</table>
			</div>
		</section>
	)
}
