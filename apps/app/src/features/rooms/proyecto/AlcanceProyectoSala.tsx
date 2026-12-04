import { paymentAssetSymbol } from "@stellar-scaffold/app-lib"
import { DagGraph } from "../../../components/DagGraph"
import { formatUsdc, shortAddr } from "../../../lib/adenda-format"
import { botonPrimario, campo, panel } from "../../../styles/controles"
import { type Room, roomApi } from "../room-api"
import type { useRoomAction } from "../room-ui"
import {
	construirNodosGrafoSala,
	describirWalletSala,
} from "./modeloProyectoSala"

export function AlcanceProyectoSala({
	room,
	path,
	action,
	draftId,
	setDraftId,
	walletDeActivacionLista,
	activate,
	mostrarGrafo = true,
}: {
	room: Room
	path: string
	action: ReturnType<typeof useRoomAction>
	draftId: string
	setDraftId: (value: string) => void
	walletDeActivacionLista: boolean
	activate: () => Promise<void>
	mostrarGrafo?: boolean
}) {
	const scope = room.scope
	if (!scope) {
		return (
			<section className={`${panel} grid gap-2`}>
				<h2 className="m-0 font-marca text-xl font-medium text-texto">
					Alcance del proyecto
				</h2>
				<p className="m-0 text-sm text-texto-secundario">
					La empresa todavía no ha publicado una propuesta de alcance para este
					proyecto.
				</p>
			</section>
		)
	}

	const grafo = construirNodosGrafoSala(room)

	return (
		<div className="grid gap-4">
			<section className={`${panel} grid min-w-0 gap-4 md:p-6`}>
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div className="grid gap-1">
						<span className="font-etiqueta text-xs text-texto-secundario">
							REVISIÓN {scope.revision}
						</span>
						<h2 className="m-0 font-marca text-xl font-medium text-texto">
							Alcance {scope.revision} ·{" "}
							{scope.accepted ? "Aprobado" : "Pendiente de aprobación"}
						</h2>
					</div>
					<span
						className={`rounded-control px-2.5 py-1 font-etiqueta text-xs font-medium ${
							scope.accepted
								? "bg-exito-fondo text-exito-texto"
								: "bg-revision-fondo text-revision-texto"
						}`}
					>
						{scope.accepted
							? "Aprobado por cliente"
							: "Pendiente de aprobación"}
					</span>
				</div>

				{scope.scope.description && (
					<p className="m-0 text-sm text-texto-secundario">
						{scope.scope.description}
					</p>
				)}

				<dl className="m-0 grid gap-3 border-0 border-y border-solid border-borde py-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
					<div className="grid gap-0.5">
						<dt className="font-etiqueta text-xs text-texto-secundario">
							Empresa (admin)
						</dt>
						<dd className="m-0 font-medium break-all text-texto">
							{describirWalletSala(room, scope.scope.admin)}
						</dd>
						<dd className="m-0 font-etiqueta text-xs text-texto-secundario">
							{shortAddr(scope.scope.admin)}
						</dd>
					</div>
					<div className="grid gap-0.5">
						<dt className="font-etiqueta text-xs text-texto-secundario">
							Cliente (funder)
						</dt>
						<dd className="m-0 font-medium break-all text-texto">
							{describirWalletSala(room, scope.scope.funder)}
						</dd>
						<dd className="m-0 font-etiqueta text-xs text-texto-secundario">
							{shortAddr(scope.scope.funder)}
						</dd>
					</div>
					<div className="grid gap-0.5">
						<dt className="font-etiqueta text-xs text-texto-secundario">
							Árbitro
						</dt>
						<dd className="m-0 font-medium break-all text-texto">
							{scope.scope.arbiter
								? describirWalletSala(room, scope.scope.arbiter)
								: "Sin árbitro"}
						</dd>
					</div>
					<div className="grid gap-0.5">
						<dt className="font-etiqueta text-xs text-texto-secundario">
							Modalidad de pago
						</dt>
						<dd className="m-0 font-medium text-texto">
							{scope.scope.payoutMode === "ByDeliverable"
								? "Pago por entregable"
								: "Pago al completar todos los entregables"}
						</dd>
					</div>
				</dl>

				<div className="grid gap-2.5">
					<h3 className="m-0 font-etiqueta text-xs tracking-wide text-texto-secundario uppercase">
						Entregables definidos ({scope.scope.deliverables.length})
					</h3>
					<ul className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2">
						{scope.scope.deliverables.map((node, index) => (
							<li
								key={`${node.title}-${index}`}
								className="grid gap-1.5 bg-fondo-niebla p-4 text-sm"
							>
								<div className="flex flex-wrap items-start justify-between gap-2">
									<strong className="font-medium text-texto">
										#{index + 1} · {node.title}
									</strong>
									<span className="font-etiqueta text-xs font-medium text-texto">
										{formatUsdc(BigInt(node.amount))} {paymentAssetSymbol}
									</span>
								</div>
								{node.description && (
									<p className="m-0 text-xs text-texto-secundario">
										{node.description}
									</p>
								)}
								<div className="flex flex-wrap gap-x-4 gap-y-1 font-etiqueta text-xs text-texto-secundario">
									<span>
										Responsable: {describirWalletSala(room, node.payee)}
									</span>
									<span>
										Límite:{" "}
										{new Date(Number(node.deadline) * 1000).toLocaleDateString(
											"es-PE",
										)}
									</span>
									{node.dependencies.length > 0 && (
										<span>Depende de #{node.dependencies.join(", #")}</span>
									)}
								</div>
							</li>
						))}
					</ul>
				</div>

				{room.role === "client" && !scope.accepted && (
					<div className="flex flex-wrap items-center justify-between gap-3 border-0 border-t border-solid border-borde pt-4">
						<p className="m-0 text-sm text-texto-secundario">
							Al aprobar el alcance confirmas los entregables, montos y fechas
							para que la empresa active el contrato en Stellar.
						</p>
						<button
							type="button"
							className={botonPrimario}
							disabled={action.busy}
							onClick={() =>
								void action.run(
									() =>
										roomApi(`${path}/scope/accept`, {
											revision: scope.revision,
											hash: scope.hash,
										}),
									"Alcance aprobado.",
								)
							}
						>
							Aprobar alcance
						</button>
					</div>
				)}

				{room.status === "draft" &&
					scope.accepted &&
					room.role === "business" && (
						<div className="grid gap-3 border-0 border-t border-solid border-borde pt-4">
							<label className="grid gap-1 text-sm font-medium text-texto">
								ID en Stellar si ya empezaste la activación
								<input
									className={campo}
									inputMode="numeric"
									placeholder="Opcional: solo si retomas una activación interrumpida"
									value={draftId}
									onChange={(event) => setDraftId(event.target.value)}
								/>
							</label>
							<div className="flex flex-wrap items-center justify-between gap-3">
								<span className="text-xs text-texto-secundario">
									{walletDeActivacionLista
										? "Wallet de empresa lista para desplegar el proyecto en Testnet."
										: "Conecta y vincula la wallet de empresa indicada en el alcance."}
								</span>
								<button
									type="button"
									className={botonPrimario}
									disabled={action.busy || !walletDeActivacionLista}
									onClick={() =>
										void action.run(activate, "Proyecto activado.")
									}
								>
									Activar en Stellar
								</button>
							</div>
						</div>
					)}
			</section>

			{mostrarGrafo && grafo.nodes.length > 0 && (
				<DagGraph
					projectId={room.chainProjectId ? BigInt(room.chainProjectId) : 0n}
					nodes={grafo.nodes}
					titles={grafo.titles}
					assetSymbol={paymentAssetSymbol}
					subtitle="Vista de dependencias del alcance propuesto (izquierda a derecha)."
					onSelectNode={() => {}}
				/>
			)}
		</div>
	)
}
