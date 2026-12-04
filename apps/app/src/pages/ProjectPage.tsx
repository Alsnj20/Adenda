import { type FC, useState } from "react"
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
import { useTableroProyecto } from "../features/tablero/useTableroProyecto"
import { parseAdendaError } from "../lib/adenda-errors"
import { shortAddr } from "../lib/adenda-format"
import { findActorByPublicKey } from "../lib/testnet-signer"
import {
	botonPrimario,
	botonSecundario,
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
						{t.role.isAdmin && !isCancelled && (
							<button
								type="button"
								className={`${botonPrimario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
								onClick={() => t.setWizardOpen(true)}
								disabled={Boolean(t.busyAction)}
							>
								+ Nueva adenda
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
						onPushUsdc={(e) => void t.handlePushGenesisUsdc(e)}
						onSwitchActor={t.handleSwitchActor}
					/>
				)}

			{(vista === "todo" || vista === "entregables") && (
				<NodeTable
					projectId={t.pid}
					project={t.project}
					nodes={t.dashboard.nodes}
					role={t.role}
					unallocatedVault={t.unallocatedVault}
					busyAction={t.busyAction}
					onSelectNode={t.openNodeDrawer}
					onClaimDeposit={t.handleClaimDeposit}
					onApproveNode={t.handleApproveNode}
					onReleaseBatch={t.handleReleaseBatch}
					onSubmitDelivery={t.handleSubmitDelivery}
					onFinalizeDelivery={t.handleFinalizeDelivery}
					onDisputeNode={t.handleDisputeNode}
					onResolveDispute={t.handleResolveDispute}
				/>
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
					canPropose={t.role.isAdmin && !isCancelled}
					getAmendmentMeta={t.getAmendmentMetaFromBundle}
					onOpenWizard={() => t.setWizardOpen(true)}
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
					onSave={(e) => void t.handleSaveNodeMeta(e)}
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
