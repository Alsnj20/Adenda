import { paymentAssetSymbol } from "@stellar-scaffold/app-lib"
import { DagGraph } from "../../../components/DagGraph"
import { formatUsdc, shortAddr } from "../../../lib/adenda-format"
import { botonPrimario, campo, panel } from "../../../styles/controles"
import { type Role, type Room, roomApi } from "../room-api"
import type { useRoomAction } from "../room-ui"
import { construirNodosGrafoSala, ROLES_SALA } from "./modeloProyectoSala"

function infoWallet(
	room: Room,
	wallet: string | undefined,
): { correo: string; rol?: Role } {
	if (!wallet) return { correo: "Sin asignar" }
	const miembro = room.members.find((m) => m.wallets.includes(wallet))
	if (miembro) return { correo: miembro.email, rol: miembro.role }
	return { correo: shortAddr(wallet) }
}

function formatoFechaCorta(segundos: string): string {
	const d = new Date(Number(segundos) * 1000)
	if (Number.isNaN(d.getTime())) return "—"
	return d.toLocaleDateString("es-PE", {
		day: "2-digit",
		month: "short",
		year: "numeric",
	})
}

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
			<section className={`${panel} grid gap-2 p-6`}>
				<h2 className="m-0 font-marca text-xl font-normal text-texto">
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
	const totalUnits = scope.scope.deliverables.reduce(
		(acc, item) => acc + BigInt(item.amount),
		0n,
	)
	const participantes = [
		{
			titulo: "Empresa",
			wallet: scope.scope.admin,
			...infoWallet(room, scope.scope.admin),
		},
		{
			titulo: "Cliente",
			wallet: scope.scope.funder,
			...infoWallet(room, scope.scope.funder),
		},
		{
			titulo: "Árbitro",
			wallet: scope.scope.arbiter,
			...infoWallet(room, scope.scope.arbiter),
		},
	]

	return (
		<div className="grid gap-6">
			<section className={`${panel} grid min-w-0 gap-7 p-6 sm:p-8`}>
				<header className="flex flex-wrap items-start justify-between gap-4">
					<div className="grid gap-1.5">
						<span className="font-etiqueta text-[11px] tracking-[0.14em] text-texto-secundario uppercase">
							Revisión {scope.revision}
						</span>
						<h2 className="m-0 font-marca text-2xl font-normal tracking-tight text-texto">
							Propuesta de alcance
						</h2>
						{scope.scope.description && (
							<p className="m-0 mt-1 max-w-2xl text-sm leading-relaxed text-texto-secundario">
								{scope.scope.description}
							</p>
						)}
					</div>
					<div className="flex flex-wrap items-center gap-2.5">
						<span
							className={`rounded-control px-3 py-1 font-etiqueta text-[11px] font-medium tracking-wider uppercase ${
								scope.accepted
									? "bg-exito-fondo text-exito-texto"
									: "bg-revision-fondo text-revision-texto"
							}`}
						>
							{scope.accepted
								? "Aprobado por cliente"
								: "Pendiente de aprobación"}
						</span>
						{room.role === "client" && !scope.accepted && (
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
								Aprobar alcance →
							</button>
						)}
					</div>
				</header>

				<dl className="m-0 grid grid-cols-1 gap-5 border-0 border-y border-solid border-borde py-5 sm:grid-cols-3">
					<div className="grid gap-1">
						<dt className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
							Total del alcance
						</dt>
						<dd className="m-0 font-marca text-2xl font-normal text-texto tabular-nums">
							{formatUsdc(totalUnits)}{" "}
							<span className="font-etiqueta text-xs text-texto-secundario">
								{paymentAssetSymbol}
							</span>
						</dd>
					</div>
					<div className="grid gap-1">
						<dt className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
							Modalidad de pago
						</dt>
						<dd className="m-0 text-sm font-medium text-texto">
							{scope.scope.payoutMode === "ByDeliverable"
								? "Por entregable"
								: "Al completar el 100%"}
						</dd>
					</div>
					<div className="grid gap-1">
						<dt className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
							Entregables
						</dt>
						<dd className="m-0 font-marca text-2xl font-normal text-texto">
							{scope.scope.deliverables.length}
						</dd>
					</div>
				</dl>

				<div className="grid gap-3">
					<h3 className="m-0 font-etiqueta text-[11px] tracking-[0.14em] text-texto-secundario uppercase">
						Participantes del contrato
					</h3>
					<dl className="m-0 grid gap-3 sm:grid-cols-3">
						{participantes.map((p) => (
							<div key={p.titulo} className="grid gap-1 bg-fondo-niebla p-4">
								<dt className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
									{p.titulo}
								</dt>
								<dd className="m-0 text-sm font-medium break-all text-texto">
									{p.correo}
								</dd>
								{p.wallet && (
									<dd className="m-0 font-etiqueta text-[11px] text-texto-secundario">
										{shortAddr(p.wallet)}
									</dd>
								)}
							</div>
						))}
					</dl>
				</div>

				<div className="grid gap-3.5">
					<h3 className="m-0 font-etiqueta text-[11px] tracking-[0.14em] text-texto-secundario uppercase">
						Entregables definidos ({scope.scope.deliverables.length})
					</h3>
					<ul className="m-0 grid list-none gap-3 p-0">
						{scope.scope.deliverables.map((node, index) => {
							const resp = infoWallet(room, node.payee)
							return (
								<li
									key={`${node.title}-${index}`}
									className="grid gap-3 bg-fondo-niebla p-5 sm:p-6"
								>
									<div className="flex flex-wrap items-baseline justify-between gap-3">
										<div className="flex min-w-0 items-baseline gap-2.5">
											<span className="font-etiqueta text-xs text-texto-secundario">
												{String(index + 1).padStart(2, "0")}
											</span>
											<strong className="font-marca text-base font-medium text-texto">
												{node.title}
											</strong>
										</div>
										<span className="font-marca text-base font-medium text-texto tabular-nums">
											{formatUsdc(BigInt(node.amount))}{" "}
											<span className="font-etiqueta text-xs font-normal text-texto-secundario">
												{paymentAssetSymbol}
											</span>
										</span>
									</div>

									{node.description && (
										<p className="m-0 text-sm leading-relaxed text-texto-secundario">
											{node.description}
										</p>
									)}

									<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-0 border-t border-solid border-borde/70 pt-3 text-xs text-texto-secundario">
										<span>
											Responsable:{" "}
											<strong className="font-medium text-texto">
												{resp.correo}
											</strong>
											{resp.rol ? ` · ${ROLES_SALA[resp.rol] ?? resp.rol}` : ""}
										</span>
										<div className="flex flex-wrap items-center gap-3 font-etiqueta text-[11px]">
											<span>Límite · {formatoFechaCorta(node.deadline)}</span>
											{node.dependencies.length > 0 && (
												<span className="bg-superficie px-2 py-0.5 text-texto">
													Depende de #{node.dependencies.join(", #")}
												</span>
											)}
										</div>
									</div>
								</li>
							)
						})}
					</ul>
				</div>

				{room.role === "client" && !scope.accepted && (
					<div className="flex flex-wrap items-center justify-between gap-4 border-0 border-t border-solid border-borde pt-5">
						<p className="m-0 max-w-xl text-sm leading-relaxed text-texto-secundario">
							Al aprobar el alcance confirmas los entregables, montos y fechas
							para que la empresa active el contrato en Stellar.
						</p>
						<button
							type="button"
							className={`${botonPrimario} min-h-11 px-6`}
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
							Aprobar alcance →
						</button>
					</div>
				)}

				{room.status === "draft" &&
					scope.accepted &&
					room.role === "business" && (
						<div className="grid gap-3 border-0 border-t border-solid border-borde pt-5">
							<label className="grid gap-1.5 text-xs font-medium text-texto">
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
									className={`${botonPrimario} min-h-11 px-6`}
									disabled={action.busy || !walletDeActivacionLista}
									onClick={() =>
										void action.run(activate, "Proyecto activado.")
									}
								>
									Activar en Stellar →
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
