import { useQuery } from "@tanstack/react-query"
import { type FC, type FormEvent, useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { AmendmentWizard } from "../components/AmendmentWizard"
import { DagGraph } from "../components/DagGraph"
import { KpiBar } from "../components/KpiBar"
import { NodeTable } from "../components/NodeTable"
import { RoleBadge } from "../components/RoleBadge"
import { BovedaBellProyecto } from "../features/tablero/BovedaBellProyecto"
import { DetalleEntregable } from "../features/tablero/DetalleEntregable"
import { ListaAdendasProyecto } from "../features/tablero/ListaAdendasProyecto"
import { ModalCancelarProyecto } from "../features/tablero/ModalCancelarProyecto"
import { agruparNodosPorBeneficiario } from "../features/tablero/nodosPorBeneficiario"
import { useTableroProyecto } from "../features/tablero/useTableroProyecto"
import { useNotification } from "../hooks/useNotification"
import { getApiBaseUrl } from "../lib/adenda-api"
import type { NodeView } from "../lib/adenda-client"
import { parseAdendaError } from "../lib/adenda-errors"
import { formatUsdc, shortAddr } from "../lib/adenda-format"
import { resolveRoomByChainPid } from "../lib/rooms-client"
import { findActorByPublicKey } from "../lib/testnet-signer"
import {
	botonPrimario,
	botonSecundario,
	campo,
	enlaceAccion,
	panel,
} from "../styles/controles"

type VistaTablero = "todo" | "entregables" | "mapa" | "adendas"

const VISTAS: Array<{ id: VistaTablero; etiqueta: string }> = [
	{ id: "todo", etiqueta: "Vista general" },
	{ id: "entregables", etiqueta: "Entregables y pagos" },
	{ id: "mapa", etiqueta: "Mapa (DAG)" },
	{ id: "adendas", etiqueta: "Adendas e historial" },
]

const ProjectPage: FC = () => {
	const { pid: pidParam } = useParams<{ pid: string }>()
	const navigate = useNavigate()
	const [vista, setVista] = useState<VistaTablero>("todo")
	const t = useTableroProyecto(pidParam)

	const { addNotification } = useNotification()
	const pidNumero = t.pid != null ? Number(t.pid) : null
	const salaQuery = useQuery({
		queryKey: ["sala-pausa", pidNumero],
		enabled: pidNumero != null,
		staleTime: 15_000,
		queryFn: async (): Promise<{
			roomId: string
			status: string
			role: string | null
		} | null> => {
			if (pidNumero == null) return null
			const roomId = await resolveRoomByChainPid(pidNumero)
			if (!roomId) return null
			const res = await fetch(`${getApiBaseUrl()}/api/rooms/${roomId}`, {
				credentials: "include",
				headers: { Accept: "application/json" },
			})
			if (!res.ok) return null
			const data = (await res.json()) as {
				status?: unknown
				role?: unknown
			}
			return {
				roomId,
				status: typeof data.status === "string" ? data.status : "",
				role: typeof data.role === "string" ? data.role : null,
			}
		},
	})
	const sala = salaQuery.data ?? null
	const pausado = sala?.status === "paused"
	const esNegocioSala = sala?.role === "business"
	const [modalPausa, setModalPausa] = useState<null | {
		modo: "pausar" | "reanudar"
	}>(null)
	const [motivoPausa, setMotivoPausa] = useState("")
	const [bloqueoLiberar, setBloqueoLiberar] = useState<string[]>([])
	const [bloqueoDisputa, setBloqueoDisputa] = useState<string[]>([])
	const [motivosDisputa, setMotivosDisputa] = useState<Record<string, string>>(
		{},
	)
	const [pausaError, setPausaError] = useState<string | null>(null)
	const [pausaOcupada, setPausaOcupada] = useState(false)

	useEffect(() => {
		if (!modalPausa) return
		const alTeclado = (e: KeyboardEvent) => {
			if (e.key === "Escape" && !pausaOcupada) setModalPausa(null)
		}
		window.addEventListener("keydown", alTeclado)
		return () => window.removeEventListener("keydown", alTeclado)
	}, [modalPausa, pausaOcupada])

	const enviarEstadoSala = async (
		estado: "paused" | "active",
		motivo: string,
	): Promise<boolean> => {
		if (!sala) return false
		setPausaOcupada(true)
		setPausaError(null)
		try {
			const res = await fetch(
				`${getApiBaseUrl()}/api/rooms/${sala.roomId}/status`,
				{
					method: "PATCH",
					credentials: "include",
					headers: {
						"Content-Type": "application/json",
						Accept: "application/json",
					},
					body: JSON.stringify({ status: estado, reason: motivo }),
				},
			)
			const data = (await res.json()) as {
				ok?: boolean
				code?: string
				releaseFirst?: string[]
				disputeRequired?: string[]
				error?: string
			}
			if (res.ok) {
				setBloqueoLiberar([])
				setBloqueoDisputa([])
				setMotivoPausa("")
				setModalPausa(null)
				await salaQuery.refetch()
				addNotification(
					estado === "paused" ? "Sala pausada." : "Sala reanudada.",
					"success",
				)
				return true
			}
			if (res.status === 409 && data.code === "release_first") {
				setBloqueoLiberar(
					Array.isArray(data.releaseFirst) ? data.releaseFirst : [],
				)
			}
			if (res.status === 409 && data.code === "dispute_required") {
				setBloqueoDisputa(
					Array.isArray(data.disputeRequired) ? data.disputeRequired : [],
				)
			}
			setPausaError(
				typeof data.error === "string"
					? data.error
					: "No se pudo cambiar el estado de la sala.",
			)
			return false
		} catch {
			setPausaError("Sin conexión con el backend de salas.")
			return false
		} finally {
			setPausaOcupada(false)
		}
	}

	const confirmarPausa = () => {
		if (!motivoPausa.trim() || motivoPausa.length > 500 || !sala) return
		void enviarEstadoSala(
			modalPausa?.modo === "reanudar" ? "active" : "paused",
			motivoPausa.trim(),
		)
	}

	const liberarYLuegoPausar = (ids: string[]) => {
		const motivo = motivoPausa.trim() || "Pausa tras liberar aprobados"
		void (async () => {
			await t.handleReleaseBatch(ids.map((id) => BigInt(id)))
			await enviarEstadoSala("paused", motivo)
		})()
	}

	const abrirDisputaBloqueadora = (nid: string) => {
		const nodo = t.dashboard?.nodes.find((n) => n.id.toString() === nid)
		const motivo = (motivosDisputa[nid] ?? "").trim()
		if (!nodo || !motivo) return
		void t.handleDisputeNode(nodo, motivo)
	}

	const avisarPausa = (accion: string) => {
		addNotification(
			`Sala pausada: ${accion} bloqueado hasta reanudar la sala.`,
			"warning",
		)
		return Promise.resolve()
	}
	const alAprobar: (nodo: NodeView) => Promise<void> = pausado
		? () => avisarPausa("la aprobación")
		: t.handleApproveNode
	const alCobrar: (ids: bigint[]) => Promise<void> = pausado
		? () => avisarPausa("el cobro")
		: t.handleReleaseBatch
	const alReclamar: (nodo: NodeView, monto: bigint) => Promise<void> = pausado
		? () => avisarPausa("el reclamo")
		: t.handleClaimDeposit
	const alEntregar: (nodo: NodeView, reintento: boolean) => Promise<void> =
		pausado ? () => avisarPausa("la entrega") : t.handleSubmitDelivery
	const alFinalizar: (nodo: NodeView) => Promise<void> = pausado
		? () => avisarPausa("la finalización")
		: t.handleFinalizeDelivery
	const alDisputar: (nodo: NodeView, motivo: string) => Promise<void> = pausado
		? () => avisarPausa("la disputa")
		: t.handleDisputeNode
	const alResolver: (nodo: NodeView, aprueba: boolean) => Promise<void> =
		pausado ? () => avisarPausa("la resolución") : t.handleResolveDispute
	const alGuardarMeta: (e: FormEvent) => Promise<void> = pausado
		? () => avisarPausa("el guardado")
		: t.handleSaveNodeMeta
	const alFondear: (e: FormEvent) => Promise<void> = pausado
		? () => avisarPausa("el fondeo")
		: t.handlePushGenesisUsdc

	if (t.pid == null) {
		return (
			<div className={`${panel} grid gap-4`}>
				<div
					className="rounded-control border border-riesgo-texto/20 bg-riesgo-fondo p-4 text-sm font-medium text-riesgo-texto"
					role="alert"
				>
					ID de proyecto inválido:{" "}
					<code className="font-etiqueta">{pidParam}</code>.
				</div>
				<div>
					<Link to="/proyectos" className={botonSecundario}>
						Volver a proyectos
					</Link>
				</div>
			</div>
		)
	}

	if (t.isLoading && !t.dashboard) {
		return (
			<div
				className={`${panel} p-6 text-sm text-texto-secundario`}
				role="status"
			>
				Cargando tablero del Proyecto #{t.pid.toString()} desde Stellar RPC…
			</div>
		)
	}

	if (t.error || !t.dashboard || !t.project) {
		const msg = t.error
			? parseAdendaError(t.error).message
			: "Proyecto no encontrado."
		return (
			<div className={`${panel} grid gap-4`}>
				<div
					className="rounded-control border border-riesgo-texto/20 bg-riesgo-fondo p-4 text-sm font-medium text-riesgo-texto"
					role="alert"
				>
					{msg}
				</div>
				<div className="flex flex-wrap gap-2">
					<button
						type="button"
						className={`${botonSecundario} cursor-pointer`}
						onClick={() => void t.refetch()}
					>
						Reintentar
					</button>
					<Link to="/proyectos" className={botonSecundario}>
						Volver a proyectos
					</Link>
				</div>
			</div>
		)
	}

	const gruposPorBeneficiario = agruparNodosPorBeneficiario(t.dashboard.nodes)
	const pid = t.pid
	const sortedAmendments = [...t.amendments].sort((a, b) => {
		if (a.executed !== b.executed) return a.executed ? 1 : -1
		return Number(b.id - a.id)
	})

	const isCancelled = Boolean(
		t.project.cancelled ||
			(t.dashboard.nodes.length > 0 &&
				t.dashboard.nodes.every((n) => n.status === "Cancelled")),
	)
	const adminActor = findActorByPublicKey(t.project.admin)
	const arbiterActor = t.project.arbiter
		? findActorByPublicKey(t.project.arbiter)
		: null

	return (
		<div className="grid gap-6 text-texto">
			<header className="grid gap-4">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<Link
						to="/proyectos"
						className={`${enlaceAccion} w-fit text-texto-secundario`}
					>
						<span aria-hidden="true">←</span> Proyectos
					</Link>
					<nav
						className="flex flex-wrap items-center gap-1.5"
						aria-label="Subvistas del proyecto"
					>
						<Link
							to={`/p/${t.pid.toString()}/dinero`}
							className={botonSecundario}
						>
							Dinero
						</Link>
						<Link
							to={`/p/${t.pid.toString()}/hitos`}
							className={botonSecundario}
						>
							Hitos
						</Link>
					</nav>
				</div>

				<div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
					<div className="grid gap-2">
						<div className="flex flex-wrap items-center gap-2">
							<h1 className="m-0 font-marca text-[clamp(1.75rem,3.5vw,2.375rem)] leading-tight font-medium">
								{t.projectMeta?.name || `Proyecto #${t.pid.toString()}`}
							</h1>
							<RoleBadge role={t.role} />
							<span
								className={`rounded-control px-2.5 py-1 text-xs font-semibold ${
									t.project.payout_mode === "AllOrNothing"
										? "bg-revision-fondo text-revision-texto"
										: "bg-fondo text-texto border border-borde"
								}`}
							>
								{t.project.payout_mode === "AllOrNothing"
									? "Todo o nada"
									: "Por entregables"}
							</span>
							{t.contractConfig && (
								<span className="rounded-control border border-borde bg-fondo px-2.5 py-1 font-etiqueta text-xs text-texto-secundario">
									Comisión {(t.contractConfig.fee_bps / 100).toFixed(2)}%
								</span>
							)}
							{isCancelled && (
								<span className="rounded-control bg-riesgo-fondo px-2.5 py-1 text-xs font-semibold text-riesgo-texto">
									Cancelado y reembolsado
								</span>
							)}
							{pausado && !isCancelled && (
								<span className="rounded-control bg-revision-fondo px-2.5 py-1 text-xs font-semibold text-revision-texto">
									Pausado
								</span>
							)}
						</div>
						<p className="m-0 text-sm text-texto-secundario">
							Proyecto #{t.pid.toString()} · PM:{" "}
							<strong className="text-texto">
								{adminActor?.label || shortAddr(t.project.admin)}
							</strong>{" "}
							· Cliente:{" "}
							<strong className="text-texto">
								{t.projectMeta?.client ||
									t.funderActor?.label ||
									shortAddr(t.project.funder)}
							</strong>
							{t.project.arbiter && (
								<>
									{" "}
									· Árbitro:{" "}
									<strong className="text-texto">
										{arbiterActor?.label || shortAddr(t.project.arbiter)}
									</strong>
								</>
							)}
						</p>
					</div>

					<div className="flex flex-wrap items-center gap-2 lg:shrink-0">
						{t.role.isAdmin && !isCancelled && !pausado && (
							<button
								type="button"
								className={`${botonPrimario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
								onClick={() => t.setWizardOpen(true)}
								disabled={Boolean(t.busyAction)}
							>
								+ Nueva adenda
							</button>
						)}
						{esNegocioSala && !isCancelled && sala && (
							<button
								type="button"
								className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
								onClick={() => {
									setBloqueoLiberar([])
									setBloqueoDisputa([])
									setPausaError(null)
									setModalPausa({ modo: pausado ? "reanudar" : "pausar" })
								}}
								disabled={pausaOcupada || salaQuery.isFetching}
							>
								{pausado ? "Reanudar sala" : "Pausar sala"}
							</button>
						)}
						<button
							type="button"
							className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
							onClick={() => void t.handleDownloadPdf()}
							disabled={Boolean(t.busyAction)}
						>
							{t.busyAction === "download-pdf"
								? "Generando PDF…"
								: "Reporte PDF"}
						</button>
						<button
							type="button"
							className={`${botonSecundario} cursor-pointer`}
							onClick={t.handleExportJson}
						>
							Exportar JSON
						</button>
						<button
							type="button"
							className={`${botonSecundario} cursor-pointer`}
							onClick={() => t.fileInputRef.current?.click()}
						>
							Importar JSON
						</button>
						<input
							ref={t.fileInputRef}
							type="file"
							accept="application/json"
							onChange={(e) => void t.handleImportJson(e)}
							className="hidden"
						/>
						{(t.role.canCancelAsArbiter || t.role.canCancel2of2) &&
							!isCancelled && (
								<button
									type="button"
									className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control border border-transparent bg-riesgo-fondo px-3 py-2 text-sm font-semibold text-riesgo-texto hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55"
									onClick={() => t.setCancelModalOpen(true)}
									disabled={Boolean(t.busyAction)}
								>
									Cancelar proyecto
								</button>
							)}
					</div>
				</div>
			</header>

			{isCancelled && (
				<div
					className="rounded-panel border border-borde bg-superficie px-4 py-3 text-sm text-texto-secundario"
					role="status"
				>
					<strong className="text-texto">Proyecto cancelado:</strong> los
					entregables aprobados se liquidaron a sus proveedores y los fondos
					restantes fueron devueltos automáticamente al Cliente.
				</div>
			)}

			{pausado && !isCancelled && (
				<div
					className="rounded-panel border border-borde bg-revision-fondo px-4 py-3 text-sm text-revision-texto"
					role="status"
				>
					<strong>Sala pausada:</strong> las acciones on-chain (proponer,
					fondear, firmar y liberar) están bloqueadas hasta reanudar. Las
					lecturas y los reportes siguen disponibles.
				</div>
			)}

			<KpiBar
				dashboard={t.dashboard}
				vaultBalance={t.vaultBalance}
				unallocatedVault={t.unallocatedVault}
			/>

			<nav aria-label="Secciones del tablero" className="flex flex-wrap gap-2">
				{VISTAS.map((v) => {
					const activa = vista === v.id
					return (
						<button
							key={v.id}
							type="button"
							aria-pressed={activa}
							onClick={() => setVista(v.id)}
							className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control border px-3.5 py-2 text-sm font-semibold ${
								activa
									? "border-transparent bg-accion text-accion-texto"
									: "border-borde bg-superficie text-texto-secundario hover:bg-fondo hover:text-texto"
							}`}
						>
							{v.etiqueta}
						</button>
					)
				})}
			</nav>

			{t.hasDraftNodes &&
				!isCancelled &&
				(vista === "todo" || vista === "entregables") && (
					<BovedaBellProyecto
						muxedAddress={t.bellWatcher.muxedAddress}
						depositsCount={t.bellWatcher.deposits.length}
						totalDetectedAmount={t.bellWatcher.totalDetectedAmount}
						totalDraftDeficit={t.totalDraftDeficit}
						unallocatedVault={t.unallocatedVault}
						role={t.role}
						busyAction={t.busyAction}
						pushAmountInput={t.pushAmountInput}
						funderActor={t.funderActor}
						bellOperatorActor={t.bellOperatorActor}
						onPushAmountChange={t.setPushAmountInput}
						onCopyBell={() => void t.handleCopyBellAddress()}
						onPushUsdc={alFondear}
						onSwitchActor={t.handleSwitchActor}
					/>
				)}

			{(vista === "todo" || vista === "entregables") && (
				<div className="grid gap-5">
					{gruposPorBeneficiario.map((grupo) => (
						<section key={grupo.clave || "sin-asignar"} className="grid gap-2">
							<h2 className="m-0 flex flex-wrap items-baseline gap-x-2 text-sm">
								<span className="font-semibold text-texto">
									{grupo.etiqueta}
								</span>
								<span className="text-texto-secundario">
									· {grupo.cantidad}{" "}
									{grupo.cantidad === 1 ? "entregable" : "entregables"} ·{" "}
									{formatUsdc(grupo.subtotal)}
								</span>
							</h2>
							<NodeTable
								projectId={pid}
								project={t.project}
								nodes={grupo.nodos}
								role={t.role}
								unallocatedVault={t.unallocatedVault}
								busyAction={t.busyAction}
								onSelectNode={t.openNodeDrawer}
								onClaimDeposit={alReclamar}
								onApproveNode={alAprobar}
								onReleaseBatch={alCobrar}
								onSubmitDelivery={alEntregar}
								onFinalizeDelivery={alFinalizar}
								onDisputeNode={alDisputar}
								onResolveDispute={alResolver}
							/>
						</section>
					))}
				</div>
			)}

			{(vista === "todo" || vista === "mapa") && (
				<DagGraph
					projectId={t.pid}
					nodes={t.dashboard.nodes}
					selectedNodeId={t.selectedNodeId}
					onSelectNode={t.openNodeDrawer}
				/>
			)}

			{(vista === "todo" || vista === "adendas") && (
				<ListaAdendasProyecto
					pid={t.pid}
					amendments={sortedAmendments}
					canPropose={t.role.isAdmin && !isCancelled && !pausado}
					getAmendmentMeta={t.getAmendmentMetaFromBundle}
					onOpenWizard={() =>
						pausado ? avisarPausa("la propuesta") : t.setWizardOpen(true)
					}
				/>
			)}

			{t.selectedNode && (
				<DetalleEntregable
					node={t.selectedNode}
					disputes={t.disputes}
					drawerTitle={t.drawerTitle}
					drawerDesc={t.drawerDesc}
					drawerEvidences={t.drawerEvidences}
					onTitleChange={t.setDrawerTitle}
					onDescChange={t.setDrawerDesc}
					onEvidencesChange={t.setDrawerEvidences}
					onSave={alGuardarMeta}
					onClose={() => t.setSelectedNodeId(null)}
				/>
			)}

			{t.cancelModalOpen && (
				<ModalCancelarProyecto
					role={t.role}
					busyAction={t.busyAction}
					preview={t.cancelPreview}
					onClose={() => t.setCancelModalOpen(false)}
					onConfirm={(byArbiter) =>
						void t.handleConfirmCancelProject(byArbiter)
					}
				/>
			)}

			{modalPausa && sala && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-navegacion/60 p-4">
					<div
						className="grid max-h-[90dvh] w-full max-w-lg gap-4 overflow-y-auto rounded-panel border border-borde bg-superficie p-5 text-texto shadow-xl md:p-6"
						role="dialog"
						aria-modal="true"
						aria-labelledby="pausa-modal-title"
					>
						<div>
							<h2
								id="pausa-modal-title"
								className="m-0 font-marca text-xl font-bold text-texto"
							>
								{modalPausa.modo === "reanudar"
									? "Reanudar sala"
									: "Pausar sala"}
							</h2>
							<p className="mt-2 mb-0 text-sm text-texto-secundario">
								{modalPausa.modo === "reanudar"
									? "La sala vuelve a estado activo y se reabren las acciones on-chain."
									: "La pausa es off-chain: antes de pausar hay que liquidar (los nodos Approved deben liberarse y los Delivered necesitan disputa abierta). El motivo queda en la auditoría."}
							</p>
						</div>

						{bloqueoLiberar.length > 0 && (
							<div
								className="grid gap-2 rounded-panel border border-revision-texto/20 bg-revision-fondo p-4 text-sm text-revision-texto"
								role="alert"
							>
								<strong>
									Nodos aprobados sin liberar: {bloqueoLiberar.join(", ")}
								</strong>
								<p className="m-0">
									Libéralos con release_batch en una transacción y luego
									reintenta la pausa.
								</p>
								<div>
									<button
										type="button"
										className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
										onClick={() => liberarYLuegoPausar(bloqueoLiberar)}
										disabled={pausaOcupada || Boolean(t.busyAction)}
									>
										Liberar ahora y reintentar pausa
									</button>
								</div>
							</div>
						)}

						{bloqueoDisputa.length > 0 && (
							<div
								className="grid gap-3 rounded-panel border border-revision-texto/20 bg-revision-fondo p-4 text-sm text-revision-texto"
								role="alert"
							>
								<strong>
									Entregados con fondos retenidos: {bloqueoDisputa.join(", ")}
								</strong>
								<p className="m-0">
									Cada nodo Delivered necesita una disputa abierta antes de
									pausar. Escribe el motivo y abre la disputa, luego reintenta
									la pausa.
								</p>
								{bloqueoDisputa.map((nid) => (
									<div key={nid} className="grid gap-1">
										<label
											className="font-semibold"
											htmlFor={`pausa-disputa-${nid}`}
										>
											Motivo de disputa · Nodo #{nid}
										</label>
										<div className="flex flex-wrap gap-2">
											<input
												id={`pausa-disputa-${nid}`}
												type="text"
												className={`${campo} min-w-0 flex-1 text-sm`}
												value={motivosDisputa[nid] ?? ""}
												onChange={(e) =>
													setMotivosDisputa((prev) => ({
														...prev,
														[nid]: e.target.value,
													}))
												}
												placeholder="Ej. entrega incompleta…"
												disabled={pausaOcupada || Boolean(t.busyAction)}
											/>
											<button
												type="button"
												className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
												onClick={() => abrirDisputaBloqueadora(nid)}
												disabled={
													pausaOcupada ||
													Boolean(t.busyAction) ||
													!(motivosDisputa[nid] ?? "").trim()
												}
											>
												Abrir disputa
											</button>
										</div>
									</div>
								))}
							</div>
						)}

						<div className="grid gap-1">
							<label
								className="text-sm font-semibold text-texto"
								htmlFor="pausa-motivo"
							>
								Motivo (queda en auditoría, máx. 500 caracteres)
							</label>
							<textarea
								id="pausa-motivo"
								className="min-h-20 rounded-control border border-borde bg-fondo p-2 text-sm text-texto"
								value={motivoPausa}
								maxLength={500}
								onChange={(e) => setMotivoPausa(e.target.value)}
								placeholder={
									modalPausa.modo === "reanudar"
										? "Ej. alcance revisado, se reanuda la operación…"
										: "Ej. pausa para revisar el alcance con el cliente…"
								}
								disabled={pausaOcupada}
							/>
						</div>

						{pausaError && (
							<p
								className="m-0 text-sm font-medium text-riesgo-texto"
								role="alert"
							>
								{pausaError}
							</p>
						)}

						<div className="flex flex-wrap justify-end gap-2 pt-1">
							<button
								type="button"
								className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
								onClick={() => setModalPausa(null)}
								disabled={pausaOcupada}
							>
								Volver
							</button>
							<button
								type="button"
								className={`${botonPrimario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
								onClick={confirmarPausa}
								disabled={
									pausaOcupada ||
									!motivoPausa.trim() ||
									motivoPausa.length > 500
								}
							>
								{pausaOcupada
									? "Guardando…"
									: modalPausa.modo === "reanudar"
										? "Confirmar reanudación"
										: "Confirmar pausa"}
							</button>
						</div>
					</div>
				</div>
			)}

			<AmendmentWizard
				projectId={t.pid}
				project={t.project}
				dashboard={t.dashboard}
				isOpen={t.wizardOpen}
				onClose={() => t.setWizardOpen(false)}
				onCreated={(aid) =>
					navigate(`/p/${t.pid?.toString()}/a/${aid.toString()}`)
				}
			/>
		</div>
	)
}

export default ProjectPage
