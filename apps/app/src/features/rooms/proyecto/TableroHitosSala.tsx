import { paymentAssetSymbol } from "@stellar-scaffold/app-lib"
import { useState } from "react"
import { DagGraph } from "../../../components/DagGraph"
import { formatUsdc, shortAddr } from "../../../lib/adenda-format"
import {
	botonPeligro,
	botonPrimario,
	botonSecundario,
	campo,
	panel,
} from "../../../styles/controles"
import { type Room } from "../room-api"
import { ActionMessage } from "../room-ui"
import {
	claseInsigniaEstado,
	construirNodosGrafoSala,
	describirWalletSala,
	etiquetaAccionEvidencia,
	etiquetaEstadoSala,
	formatoMontoAsset,
	tiempoRevisionRestante,
} from "./modeloProyectoSala"
import { type RoomOperationsController } from "./useRoomOperations"

type FiltroHitos = "todos" | "accion" | "revision" | "pagados"

function motivosBloqueoEntregable(
	room: Room,
	node: Room["deliverables"][number],
	ops: RoomOperationsController,
	signerAddress?: string | null,
): string[] {
	const status = node.status.toLowerCase()
	if (status === "released" || status === "cancelled") return []

	const motivos: string[] = []
	const amount = node.amount ? BigInt(node.amount) : 0n
	const funded = node.fundedAmount ? BigInt(node.fundedAmount) : 0n

	const depsPendientes = (node.dependencies ?? []).filter((depId) => {
		const dep = room.deliverables.find((d) => d.id === depId)
		if (!dep) return false
		return !["approved", "released"].includes(dep.status.toLowerCase())
	})
	for (const depId of depsPendientes) {
		motivos.push(`Espera aprobación del entregable #${depId}`)
	}

	if (status === "draft" || (amount > 0n && funded < amount)) {
		motivos.push("Falta fondear")
	}

	if (status === "funded" || status === "disputed") {
		if (!signerAddress) {
			motivos.push("Conecta y vincula tu wallet")
		} else if (
			(ops.isProvider || ops.isBusiness) &&
			node.payee &&
			node.payee !== signerAddress
		) {
			motivos.push("Solo la wallet del proveedor puede entregar")
		} else if (status === "disputed" && ops.isArbiter && !ops.expectedArbiter) {
			motivos.push("Solo la wallet del árbitro puede resolver")
		}
	}

	if (status === "delivered" && ops.isClient && !ops.expectedClient) {
		motivos.push("Solo la wallet del cliente puede aprobar")
	}

	if (status === "approved" && ops.isBusiness && !ops.expectedBusiness) {
		motivos.push("Solo la wallet de la empresa puede liberar")
	}

	return motivos
}

export function TableroHitosSala({
	room,
	ops,
	signerAddress,
	mostrarGrafo,
}: {
	room: Room
	ops: RoomOperationsController
	signerAddress?: string | null
	mostrarGrafo: boolean
}) {
	const [selectedId, setSelectedId] = useState<string | null>(
		() => room.deliverables[0]?.id ?? null,
	)
	const [filtro, setFiltro] = useState<FiltroHitos>("todos")
	const grafo = construirNodosGrafoSala(room)

	const puedeActuar = (node: Room["deliverables"][number]) => {
		if (!ops.active) return null
		const status = node.status.toLowerCase()
		const ownDelivery =
			(ops.isBusiness || ops.isProvider) &&
			node.payee === signerAddress &&
			["funded", "disputed"].includes(status)
		const review = ops.isClient && status === "delivered"
		const resolve = ops.isArbiter && status === "disputed"
		const finalize =
			ops.isBusiness &&
			status === "delivered" &&
			Boolean(node.reviewDeadline) &&
			Number(node.reviewDeadline) * 1000 <= Date.now()
		return { ownDelivery, review, resolve, finalize }
	}

	const entregablesFiltrados = room.deliverables.filter((node) => {
		const status = node.status.toLowerCase()
		if (filtro === "revision") {
			return status === "delivered" || status === "disputed"
		}
		if (filtro === "pagados") {
			return status === "released" || status === "approved"
		}
		if (filtro === "accion") {
			const perm = puedeActuar(node)
			return Boolean(
				perm &&
					(perm.ownDelivery || perm.review || perm.resolve || perm.finalize),
			)
		}
		return true
	})

	const nodoSeleccionado =
		room.deliverables.find((n) => n.id === selectedId) ??
		entregablesFiltrados[0] ??
		room.deliverables[0] ??
		null

	const selectedBigInt =
		nodoSeleccionado && /^\d+$/.test(nodoSeleccionado.id)
			? BigInt(nodoSeleccionado.id)
			: null

	return (
		<div className="grid gap-4">
			<ActionMessage error={ops.action.error} notice={ops.action.notice} />

			{ops.pendingLog && (
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-revision-fondo p-4 text-sm text-revision-texto">
					<span>
						La transacción ya se confirmó en Stellar, pero faltó registrar la
						evidencia en la sala.
					</span>
					<button
						type="button"
						className={botonPrimario}
						disabled={ops.action.busy}
						onClick={() =>
							void ops.action.run(
								() => ops.storeLog(ops.pendingLog!),
								"Evidencia registrada.",
							)
						}
					>
						Reintentar registro de evidencia
					</button>
				</div>
			)}

			<div className="flex flex-wrap items-center gap-2">
				{(
					[
						["todos", "Todos"],
						["accion", "Con acción"],
						["revision", "En revisión"],
						["pagados", "Pagados"],
					] as const
				).map(([id, etiqueta]) => (
					<button
						key={id}
						type="button"
						onClick={() => setFiltro(id)}
						className={filtro === id ? botonPrimario : botonSecundario}
					>
						{etiqueta}
					</button>
				))}

				{ops.active && ops.isBusiness && ops.approvedNodeIds.length > 0 && (
					<button
						type="button"
						className={botonPrimario}
						disabled={ops.unavailable || !ops.expectedBusiness}
						onClick={() => ops.payApprovedBatch()}
					>
						Pagar entregables aprobados ({ops.approvedNodeIds.length})
					</button>
				)}
			</div>

			<div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
				<div className="min-w-0">
					{mostrarGrafo ? (
						<DagGraph
							projectId={room.chainProjectId ? BigInt(room.chainProjectId) : 0n}
							nodes={grafo.nodes}
							titles={grafo.titles}
							assetSymbol={paymentAssetSymbol}
							selectedNodeId={selectedBigInt}
							subtitle="Haz clic en un entregable para ver su detalle y acciones a la derecha."
							onSelectNode={(id) => setSelectedId(id.toString())}
						/>
					) : (
						<section className={`${panel} grid gap-4 overflow-x-auto`}>
							{room.deliverables.length === 0 ? (
								<p className="m-0 text-sm text-texto-secundario">
									Todavía no hay entregables activos en esta sala.
								</p>
							) : entregablesFiltrados.length === 0 ? (
								<p className="m-0 text-sm text-texto-secundario">
									Ningún entregable coincide con el filtro actual.
								</p>
							) : (
								<table className="w-full min-w-[640px] border-collapse text-left text-sm">
									<thead>
										<tr className="border-0 border-b border-solid border-borde/70 text-xs text-texto-secundario">
											<th className="pb-3 font-normal">Entregable</th>
											<th className="pb-3 font-normal">Encargado</th>
											<th className="pb-3 font-normal">Espera a</th>
											<th className="pb-3 font-normal">Respaldo</th>
											<th className="pb-3 font-normal">Fondeo</th>
											<th className="pb-3 font-normal">Vence</th>
											<th className="pb-3 text-right font-normal">Acción</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-borde/50">
										{entregablesFiltrados.map((node) => {
											const amount = node.amount ? BigInt(node.amount) : null
											const funded = node.fundedAmount
												? BigInt(node.fundedAmount)
												: 0n
											const pct =
												amount && amount > 0n
													? Math.min(100, Number((funded * 100n) / amount))
													: 0
											const seleccionado = nodoSeleccionado?.id === node.id
											const perm = puedeActuar(node)
											const bloqueos = motivosBloqueoEntregable(
												room,
												node,
												ops,
												signerAddress,
											)
											const etiquetaAccion = perm?.ownDelivery
												? "Entregar"
												: perm?.review
													? "Revisar"
													: perm?.resolve
														? "Resolver"
														: perm?.finalize
															? "Finalizar"
															: null

											return (
												<tr
													key={node.id}
													onClick={() => setSelectedId(node.id)}
													className={`cursor-pointer transition-colors ${
														seleccionado
															? "bg-superficie-menta"
															: "hover:bg-fondo-niebla/60"
													}`}
												>
													<td className="py-3.5 pr-3 align-top">
														<div className="font-normal text-texto">
															{node.title}
															{amount != null && (
																<span className="text-texto-secundario">
																	{" "}
																	· {formatoMontoAsset(amount, true)}
																</span>
															)}
														</div>
														<span className="font-etiqueta text-[11px] text-texto-secundario">
															#{node.id}
														</span>
														{bloqueos.length > 0 && (
															<div className="mt-1.5 flex flex-wrap gap-1">
																{bloqueos.map((motivo) => (
																	<span
																		key={motivo}
																		className="inline-flex rounded-control bg-revision-fondo px-2 py-0.5 text-[10px] text-revision-texto"
																	>
																		{motivo}
																	</span>
																))}
															</div>
														)}
													</td>
													<td className="py-3.5 pr-3 align-top text-xs text-texto-secundario">
														{node.payee
															? describirWalletSala(room, node.payee)
															: "—"}
													</td>
													<td className="py-3.5 pr-3 align-top font-etiqueta text-xs text-texto-secundario">
														{node.dependencies && node.dependencies.length > 0
															? `espera #${node.dependencies.join(", #")}`
															: "✓"}
													</td>
													<td className="py-3.5 pr-3 align-top">
														<span
															className={`inline-flex items-center gap-1.5 rounded-control px-2 py-0.5 text-xs ${claseInsigniaEstado(node.status)}`}
														>
															<span
																aria-hidden="true"
																className="size-1.5 rounded-full bg-current"
															/>
															{etiquetaEstadoSala(node.status)}
														</span>
													</td>
													<td className="py-3.5 pr-3 align-top">
														<div className="grid w-28 gap-1">
															<span className="font-etiqueta text-[11px] text-texto-secundario">
																{pct}% · {formatoMontoAsset(funded, true)}
															</span>
															<div className="h-1.5 bg-fondo-niebla">
																<div
																	className="h-full bg-accion"
																	style={{ width: `${pct}%` }}
																/>
															</div>
														</div>
													</td>
													<td className="py-3.5 pr-3 align-top font-etiqueta text-xs text-texto-secundario">
														{node.deadline
															? new Date(
																	Number(node.deadline) * 1000,
																).toLocaleDateString("es-PE", {
																	day: "2-digit",
																	month: "short",
																})
															: "—"}
													</td>
													<td className="py-3.5 text-right align-top">
														{etiquetaAccion ? (
															<button
																type="button"
																onClick={(event) => {
																	event.stopPropagation()
																	setSelectedId(node.id)
																}}
																className={botonPrimario}
															>
																{etiquetaAccion}
															</button>
														) : (
															<span className="text-xs text-texto-secundario">
																{node.status.toLowerCase() === "released"
																	? "Pagado ✓"
																	: "Ver"}
															</span>
														)}
													</td>
												</tr>
											)
										})}
									</tbody>
								</table>
							)}
						</section>
					)}
				</div>

				<aside className={`${panel} grid content-start gap-4`}>
					<span className="font-etiqueta text-[11px] tracking-wider text-texto-secundario uppercase">
						{mostrarGrafo ? "Entregable seleccionado" : "Detalle"}
					</span>

					{!nodoSeleccionado ? (
						<p className="m-0 text-sm text-texto-secundario">
							Selecciona un entregable para ver su estado, evidencia y acciones.
						</p>
					) : (
						<DetalleEntregableRail
							room={room}
							node={nodoSeleccionado}
							ops={ops}
							perm={puedeActuar(nodoSeleccionado)}
							bloqueos={motivosBloqueoEntregable(
								room,
								nodoSeleccionado,
								ops,
								signerAddress,
							)}
						/>
					)}
				</aside>
			</div>
		</div>
	)
}

function DetalleEntregableRail({
	room,
	node,
	ops,
	perm,
	bloqueos,
}: {
	room: Room
	node: Room["deliverables"][number]
	ops: RoomOperationsController
	perm: {
		ownDelivery: boolean
		review: boolean
		resolve: boolean
		finalize: boolean
	} | null
	bloqueos: string[]
}) {
	const amount = node.amount ? BigInt(node.amount) : null
	const funded = node.fundedAmount ? BigInt(node.fundedAmount) : 0n
	const status = node.status.toLowerCase()
	const cuentaRegresiva =
		status === "delivered" ? tiempoRevisionRestante(node.reviewDeadline) : null
	const tieneAccion = Boolean(
		perm && (perm.ownDelivery || perm.review || perm.resolve || perm.finalize),
	)
	const note = ops.notes[node.id] || { note: "", evidenceUri: "" }
	const edit = (key: "note" | "evidenceUri", value: string) =>
		ops.setNotes({ ...ops.notes, [node.id]: { ...note, [key]: value } })

	return (
		<div className="grid gap-4 text-sm">
			<div className="grid gap-1">
				<h2 className="m-0 font-marca text-xl font-normal text-texto">
					#{node.id} · {node.title}
					{amount != null && ` — ${formatUsdc(amount)} ${paymentAssetSymbol}`}
				</h2>
				{node.description && (
					<p className="m-0 text-xs text-texto-secundario">
						{node.description}
					</p>
				)}
			</div>

			<dl className="m-0 grid gap-2 text-xs">
				<div className="grid grid-cols-[90px_minmax(0,1fr)] gap-2">
					<dt className="text-texto-secundario">Encargado</dt>
					<dd className="m-0 break-all text-texto">
						{node.payee ? describirWalletSala(room, node.payee) : "—"}
					</dd>
				</div>
				<div className="grid grid-cols-[90px_minmax(0,1fr)] gap-2">
					<dt className="text-texto-secundario">Espera a</dt>
					<dd className="m-0 text-texto">
						{node.dependencies && node.dependencies.length > 0
							? `Entregable #${node.dependencies.join(", #")}`
							: "Sin dependencias"}
					</dd>
				</div>
				<div className="grid grid-cols-[90px_minmax(0,1fr)] gap-2">
					<dt className="text-texto-secundario">Respaldo</dt>
					<dd className="m-0 text-texto">
						{etiquetaEstadoSala(node.status)} · {formatoMontoAsset(funded, true)}
					</dd>
				</div>
				{node.deadline && (
					<div className="grid grid-cols-[90px_minmax(0,1fr)] gap-2">
						<dt className="text-texto-secundario">Vence</dt>
						<dd className="m-0 text-texto">
							{new Date(Number(node.deadline) * 1000).toLocaleDateString(
								"es-PE",
							)}
						</dd>
					</div>
				)}
			</dl>

			{cuentaRegresiva && (
				<p className="m-0 rounded-control bg-revision-fondo px-3 py-2 text-xs text-revision-texto">
					{cuentaRegresiva}
				</p>
			)}

			{bloqueos.length > 0 && (
				<div className="grid gap-1.5 rounded-control bg-revision-fondo/70 p-3 text-xs text-revision-texto">
					<span className="font-etiqueta text-[10px] tracking-wider uppercase">
						Bloqueos actuales
					</span>
					<ul className="m-0 grid list-none gap-1 p-0">
						{bloqueos.map((motivo) => (
							<li key={motivo}>• {motivo}</li>
						))}
					</ul>
				</div>
			)}

			{node.disputes && node.disputes.length > 0 && (
				<div className="grid gap-2 border-0 border-t border-solid border-borde/70 pt-3">
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						Evidencia y bitácora
					</span>
					<ul className="m-0 grid list-none gap-2 p-0 text-xs">
						{node.disputes.map((entry, idx) => (
							<li
								key={`${node.id}-ev-${idx}`}
								className="grid gap-0.5 bg-fondo-niebla p-2.5"
							>
								<div className="flex items-center justify-between gap-2">
									<span className="font-medium text-texto">
										{etiquetaAccionEvidencia(entry.action)}
									</span>
									{entry.actor && (
										<span className="font-etiqueta text-[10px] text-texto-secundario">
											{shortAddr(entry.actor)}
										</span>
									)}
								</div>
								<p className="m-0 text-texto-secundario">
									{entry.note}
									{entry.evidenceUri &&
										/^https:\/\//i.test(entry.evidenceUri) && (
											<>
												{" "}
												·{" "}
												<a
													href={entry.evidenceUri}
													target="_blank"
													rel="noreferrer"
													className="text-violeta underline"
												>
													ver comprobante →
												</a>
											</>
										)}
								</p>
							</li>
						))}
					</ul>
				</div>
			)}

			{tieneAccion && perm && (
				<fieldset className="m-0 grid gap-3 border-0 border-t border-solid border-borde/70 pt-3">
					<legend className="sr-only">Acciones para {node.title}</legend>
					{(perm.ownDelivery || perm.review || perm.resolve) && (
						<div className="grid gap-2.5">
							<label className="grid gap-1 text-xs text-texto-secundario">
								Nota del entregable
								<input
									className={campo}
									placeholder={
										perm.ownDelivery
											? "Resume lo entregado"
											: perm.review
												? "Motivo (si abres disputa)"
												: "Resolución del árbitro"
									}
									value={note.note}
									onChange={(event) => edit("note", event.target.value)}
								/>
							</label>
							{!perm.resolve && (
								<label className="grid gap-1 text-xs text-texto-secundario">
									Enlace a evidencia
									<input
										className={campo}
										type="url"
										placeholder="https://..."
										value={note.evidenceUri}
										onChange={(event) =>
											edit("evidenceUri", event.target.value)
										}
									/>
								</label>
							)}
						</div>
					)}

					<div className="grid gap-2">
						{perm.ownDelivery && (
							<button
								type="button"
								className={`${botonPrimario} w-full`}
								disabled={ops.unavailable}
								onClick={() => ops.logAction(node.id, "deliver")}
							>
								Enviar entrega
							</button>
						)}
						{perm.review && (
							<>
								<button
									type="button"
									className={`${botonPrimario} w-full`}
									disabled={ops.unavailable || !ops.expectedClient}
									onClick={() => ops.approveDeliverable(node.id)}
								>
									Aprobar entrega
								</button>
								<button
									type="button"
									className={`${botonPeligro} w-full`}
									disabled={ops.unavailable || !ops.expectedClient}
									onClick={() => ops.logAction(node.id, "dispute")}
								>
									Abrir disputa
								</button>
							</>
						)}
						{perm.resolve && (
							<>
								<button
									type="button"
									className={`${botonPrimario} w-full`}
									disabled={ops.unavailable || !ops.expectedArbiter}
									onClick={() => ops.logAction(node.id, "resolve", true)}
								>
									Resolver y aprobar
								</button>
								<button
									type="button"
									className={`${botonSecundario} w-full`}
									disabled={ops.unavailable || !ops.expectedArbiter}
									onClick={() => ops.logAction(node.id, "resolve")}
								>
									Resolver y devolver
								</button>
							</>
						)}
						{perm.finalize && (
							<button
								type="button"
								className={`${botonPrimario} w-full`}
								disabled={ops.unavailable || !ops.expectedBusiness}
								onClick={() => ops.finalizeDeliverable(node.id)}
							>
								Finalizar revisión
							</button>
						)}
					</div>
				</fieldset>
			)}
		</div>
	)
}
