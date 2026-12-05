import { useState } from "react"
import { Link, useParams, useSearchParams } from "react-router-dom"
import { DagGraph } from "../components/DagGraph"
import { RoleBadge } from "../components/RoleBadge"
import { SignFundPanel } from "../components/SignFundPanel"
import { TablaEntregablesCliente } from "../features/cliente/TablaEntregablesCliente"
import { detectarCuelloDeBotella } from "../features/perspectiva/modelo"
import { useTableroProyecto } from "../features/tablero/useTableroProyecto"
import { useProjectMeta } from "../hooks/useProjectMeta"
import { deriveMuxedContractAddress } from "../lib/adenda-bell"
import { getAdendaConfig } from "../lib/adenda-client"
import { parseAdendaError } from "../lib/adenda-errors"
import {
	formatBps,
	formatDeadline,
	formatUsdc,
	shortAddr,
} from "../lib/adenda-format"
import { botonSecundario, enlaceAccion, panel } from "../styles/controles"

type VistaCliente = "entregables" | "mapa" | "cambios" | "historial"

const VISTAS: { id: VistaCliente; titulo: string; subtitulo: string }[] = [
	{
		id: "entregables",
		titulo: "Entregables y pagos",
		subtitulo: "Mira el avance y lo pagado",
	},
	{ id: "mapa", titulo: "Mapa (DAG)", subtitulo: "Dónde está el freno" },
	{ id: "cambios", titulo: "Cambios", subtitulo: "Aprueba y deposita" },
	{ id: "historial", titulo: "Historial", subtitulo: "Versiones y recibos" },
]

export default function ClienteProyectoPage() {
	const { pid: pidParam } = useParams<{ pid: string }>()
	const [searchParams, setSearchParams] = useSearchParams()
	const vistaInicial =
		(searchParams.get("vista") as VistaCliente) || "entregables"
	const [vista, setVista] = useState<VistaCliente>(
		VISTAS.some((v) => v.id === vistaInicial) ? vistaInicial : "entregables",
	)

	const t = useTableroProyecto(pidParam)
	const { getNode } = useProjectMeta(t.pid)

	function cambiarVista(nueva: VistaCliente) {
		setVista(nueva)
		setSearchParams({ vista: nueva }, { replace: true })
	}

	if (t.pid == null) {
		return (
			<div className={`${panel} grid gap-3`}>
				<p className="m-0 text-sm text-riesgo-texto" role="alert">
					ID de proyecto inválido: {pidParam}
				</p>
				<Link to="/cliente" className={`${botonSecundario} w-fit`}>
					Volver al resumen
				</Link>
			</div>
		)
	}

	if (t.isLoading && !t.dashboard) {
		return (
			<p className={`${panel} m-0 text-sm text-texto-secundario`} role="status">
				Cargando vista Cliente del proyecto #{t.pid.toString()}…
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
				<Link to="/cliente" className={`${botonSecundario} w-fit`}>
					Volver al resumen
				</Link>
			</div>
		)
	}

	const activos = t.dashboard.nodes.filter((n) => n.status !== "Cancelled")
	const freno = detectarCuelloDeBotella(activos)
	const adendaPendiente = t.amendments.find((a) => !a.executed)
	const config = getAdendaConfig()
	const muxedAdenda =
		adendaPendiente && config.adendaContractId
			? deriveMuxedContractAddress(
					config.adendaContractId,
					t.pid,
					adendaPendiente.id,
				)
			: ""

	return (
		<div className="grid gap-6 text-texto">
			<header className="grid gap-3">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<Link
						to="/cliente"
						className={`${enlaceAccion} text-texto-secundario`}
					>
						← Resumen Cliente
					</Link>
					<div className="flex flex-wrap gap-2">
						<Link
							to={`/cliente/p/${t.pid.toString()}/depositos`}
							className={botonSecundario}
						>
							Mis depósitos
						</Link>
						<Link to={`/p/${t.pid.toString()}`} className={botonSecundario}>
							Ver tablero Empresa
						</Link>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<h1 className="m-0 font-marca text-[clamp(1.75rem,3vw,2.25rem)] font-medium">
						{t.projectMeta?.name || `Proyecto #${t.pid.toString()}`}
					</h1>
					<RoleBadge role={t.role} />
					<span className="rounded-control border border-borde bg-fondo px-2.5 py-1 text-xs font-semibold text-texto-secundario">
						v{t.project.version.toString()} · cobertura{" "}
						{formatBps(t.dashboard.coverage_bps)}
					</span>
				</div>
			</header>

			<div
				className="grid grid-cols-2 gap-2 md:grid-cols-4"
				role="tablist"
				aria-label="Secciones de proyecto para Cliente"
			>
				{VISTAS.map((item) => {
					const activo = vista === item.id
					return (
						<button
							key={item.id}
							type="button"
							role="tab"
							aria-selected={activo}
							onClick={() => cambiarVista(item.id)}
							className={`grid cursor-pointer gap-0.5 rounded-panel border p-3 text-left ${
								activo
									? "border-navegacion bg-navegacion text-texto-inverso"
									: "border-borde bg-superficie text-texto hover:bg-fondo"
							}`}
						>
							<span className="font-marca text-sm font-bold">
								{item.titulo}
							</span>
							<span
								className={`text-xs ${
									activo ? "text-texto-inverso-suave" : "text-texto-secundario"
								}`}
							>
								{item.subtitulo}
							</span>
						</button>
					)
				})}
			</div>

			{vista === "entregables" && (
				<TablaEntregablesCliente
					pid={t.pid}
					nodos={activos}
					presupuesto={t.dashboard.budget}
					puedeAprobarRol={t.role.isFunder || t.role.isArbiter}
					ocupado={Boolean(t.busyAction)}
					getNodeMeta={getNode}
					onAprobar={(nodo) => void t.handleApproveNode(nodo)}
				/>
			)}

			{vista === "mapa" && (
				<section className="grid gap-4">
					{freno && (
						<div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-revision-texto/25 bg-revision-fondo p-4 text-revision-texto">
							<div className="grid gap-0.5">
								<strong className="font-marca text-sm">
									Foco actual:{" "}
									{getNode(freno.id)?.title ||
										`Entregable #${freno.id.toString()}`}
								</strong>
								<span className="text-xs">
									Estado {freno.status} · encargado {shortAddr(freno.payee)} ·
									vence {formatDeadline(freno.deadline)}
								</span>
							</div>
							{adendaPendiente && (
								<button
									type="button"
									className={`${botonSecundario} cursor-pointer`}
									onClick={() => cambiarVista("cambios")}
								>
									Ver cambio #{adendaPendiente.id.toString()}
								</button>
							)}
						</div>
					)}
					<DagGraph
						projectId={t.pid}
						nodes={t.dashboard.nodes}
						selectedNodeId={t.selectedNodeId}
						onSelectNode={(nid) => t.setSelectedNodeId(nid)}
					/>
				</section>
			)}

			{vista === "cambios" && (
				<section className="grid gap-4">
					{adendaPendiente ? (
						<>
							<div className="flex flex-wrap items-center justify-between gap-2">
								<h2 className="m-0 font-marca text-lg font-bold">
									Cambio #{adendaPendiente.id.toString()} pendiente
								</h2>
								<Link
									to={`/p/${t.pid.toString()}/a/${adendaPendiente.id.toString()}`}
									className={botonSecundario}
								>
									Abrir detalle completo →
								</Link>
							</div>
							<SignFundPanel
								projectId={t.pid}
								amendmentId={adendaPendiente.id}
								project={t.project}
								dashboard={t.dashboard}
								amendment={adendaPendiente}
								muxedAddress={muxedAdenda}
								onMutated={() => void t.refetch()}
							/>
						</>
					) : (
						<p className={`${panel} m-0 text-sm text-texto-secundario`}>
							No hay adendas pendientes de firma o fondeo en este proyecto.
						</p>
					)}
				</section>
			)}

			{vista === "historial" && (
				<section className="grid gap-4">
					<div className={`${panel} grid gap-3`}>
						<div className="flex flex-wrap items-center justify-between gap-2">
							<h2 className="m-0 font-marca text-lg font-bold">Versiones</h2>
							<button
								type="button"
								className={`${botonSecundario} cursor-pointer`}
								onClick={() => void t.handleDownloadPdf()}
							>
								Descargar comprobantes PDF
							</button>
						</div>
						<ul className="m-0 grid list-none gap-2 p-0 text-sm">
							<li className="flex items-center justify-between rounded-control border border-borde bg-fondo px-3 py-2.5">
								<span>
									<strong>v1 · Acuerdo inicial</strong> · {activos.length}{" "}
									entregables
								</span>
								<span className="rounded-control bg-exito-fondo px-2 py-0.5 text-xs font-semibold text-exito-texto">
									Activa
								</span>
							</li>
							{t.amendments.map((am) => (
								<li
									key={am.id.toString()}
									className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-borde bg-fondo px-3 py-2.5"
								>
									<span>
										<strong>Cambio #{am.id.toString()}</strong> · firmas{" "}
										{am.signatures.length}/{am.required_signers.length} · fondeo{" "}
										{formatUsdc(am.funded_so_far, { compact: true })}/
										{formatUsdc(am.required_funding, { compact: true })}
									</span>
									<Link
										to={`/p/${t.pid?.toString()}/a/${am.id.toString()}`}
										className="text-xs font-semibold text-texto hover:underline"
									>
										{am.executed ? "Ver comprobante" : "Ir a aprobar"} →
									</Link>
								</li>
							))}
						</ul>
					</div>

					<p className={`${panel} m-0 text-xs text-texto-secundario`}>
						Cierre de proyecto: la cancelación con reembolso (
						<code>cancel_project</code>) requiere firma 2-de-2 entre Empresa y
						Cliente (o intervención del Árbitro si hay entregas o disputas
						activas).
					</p>
				</section>
			)}
		</div>
	)
}
