import { paymentAssetSymbol } from "@stellar-scaffold/app-lib"
import { useState } from "react"
import { parseUsdc, shortAddr } from "../../../lib/adenda-format"
import {
	botonPrimario,
	botonSecundario,
	campo,
	panel,
} from "../../../styles/controles"
import type { Room } from "../room-api"
import { ActionMessage } from "../room-ui"
import { describirWalletSala, formatoMontoAsset } from "./modeloProyectoSala"
import type { RoomOperationsController } from "./useRoomOperations"

export function AdendasSala({
	room,
	ops,
	signerAddress,
	irADinero,
}: {
	room: Room
	ops: RoomOperationsController
	signerAddress?: string | null
	irADinero?: () => void
}) {
	const [modo, setModo] = useState<"modificar" | "nuevo">("modificar")
	const [amendmentNode, setAmendmentNode] = useState("")
	const [amendmentAmount, setAmendmentAmount] = useState("")
	const [amendmentDeadline, setAmendmentDeadline] = useState("")
	const [nuevoPayee, setNuevoPayee] = useState("")
	const [nuevoMonto, setNuevoMonto] = useState("")
	const [nuevaFecha, setNuevaFecha] = useState("")
	const [nuevasDeps, setNuevasDeps] = useState<string[]>([])

	const pending = room.pendingAmendment
	const signedSet = new Set(pending?.signatures ?? [])
	const reqSigCount = pending?.requiredSigners.length ?? 0
	const sigCount = pending?.signatures?.length ?? 0
	const sigPct =
		reqSigCount > 0
			? Math.min(100, Math.round((sigCount / reqSigCount) * 100))
			: 0
	const canSignPending = Boolean(
		pending &&
			signerAddress &&
			pending.requiredSigners.includes(signerAddress) &&
			!signedSet.has(signerAddress),
	)

	const requiredFunding = pending?.requiredFunding
		? BigInt(pending.requiredFunding)
		: 0n
	const fundedSoFar = pending?.fundedAmount ? BigInt(pending.fundedAmount) : 0n
	const fundPct =
		requiredFunding > 0n
			? Math.min(100, Number((fundedSoFar * 100n) / requiredFunding))
			: 100

	const walletsParticipantes = room.members.flatMap((m) =>
		m.wallets.map((w) => ({
			wallet: w,
			etiqueta: `${m.email} · ${shortAddr(w)}`,
		})),
	)

	const toggleDep = (id: string) => {
		setNuevasDeps((prev) =>
			prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
		)
	}

	return (
		<div className="grid gap-5">
			<ActionMessage error={ops.action.error} notice={ops.action.notice} />

			{pending ? (
				<div className="grid gap-5 lg:grid-cols-2">
					<section className={`${panel} grid gap-4 md:p-6`}>
						<div className="flex flex-wrap items-center justify-between gap-2">
							<div>
								<span className="font-etiqueta text-xs text-texto-secundario">
									ADENDA ACTIVA EN STELLAR
								</span>
								<h2 className="m-0 font-marca text-xl font-medium text-texto">
									Adenda #{pending.id} · Firmas requeridas
								</h2>
							</div>
							<span
								className={`rounded-control px-2.5 py-1 font-etiqueta text-xs font-medium ${
									sigCount >= reqSigCount && reqSigCount > 0
										? "bg-exito-fondo text-exito-texto"
										: "bg-revision-fondo text-revision-texto"
								}`}
							>
								{sigCount} / {reqSigCount} firmadas
							</span>
						</div>

						<progress
							className="block h-2 w-full overflow-hidden rounded-none border-0 bg-progreso-fondo text-progreso [&::-moz-progress-bar]:bg-progreso [&::-webkit-progress-bar]:bg-progreso-fondo [&::-webkit-progress-value]:bg-progreso"
							value={sigPct}
							max={100}
							aria-label="Progreso de firmas de la adenda"
						/>

						<ul className="m-0 grid list-none gap-2 p-0">
							{pending.requiredSigners.map((addr) => {
								const firmo = signedSet.has(addr)
								const soyYo = signerAddress === addr
								return (
									<li
										key={addr}
										className="flex flex-wrap items-center justify-between gap-2 bg-fondo-niebla px-3.5 py-2.5 text-sm"
									>
										<div className="min-w-0">
											<div className="flex flex-wrap items-center gap-1.5 font-medium text-texto">
												<span>{describirWalletSala(room, addr)}</span>
												{soyYo && (
													<span className="rounded-control bg-navegacion px-1.5 py-0.5 font-etiqueta text-[0.6875rem] text-texto-inverso">
														Tú
													</span>
												)}
											</div>
											<span className="font-etiqueta text-xs text-texto-secundario">
												{shortAddr(addr)}
											</span>
										</div>
										<span
											className={`rounded-control px-2 py-0.5 font-etiqueta text-xs font-medium ${
												firmo
													? "bg-exito-fondo text-exito-texto"
													: "bg-revision-fondo text-revision-texto"
											}`}
										>
											{firmo ? "Firmado" : "Pendiente"}
										</span>
									</li>
								)
							})}
						</ul>

						{canSignPending && (
							<button
								type="button"
								className={botonPrimario}
								disabled={ops.unavailable}
								onClick={() => ops.signPendingAmendment(pending.id)}
							>
								Firmar adenda
							</button>
						)}
					</section>

					<section className={`${panel} grid content-start gap-4 md:p-6`}>
						<div>
							<span className="font-etiqueta text-xs text-texto-secundario">
								RESPALDO FINANCIERO
							</span>
							<h3 className="m-0 font-marca text-xl font-medium text-texto">
								Fondeo de la adenda
							</h3>
						</div>

						{requiredFunding > 0n ? (
							<>
								<div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
									<span className="text-texto-secundario">
										Fondeado para Adenda #{pending.id}
									</span>
									<strong className="font-etiqueta text-texto">
										{formatoMontoAsset(fundedSoFar)} /{" "}
										{formatoMontoAsset(requiredFunding)}
									</strong>
								</div>
								<progress
									className="block h-2 w-full overflow-hidden rounded-none border-0 bg-progreso-fondo text-progreso [&::-moz-progress-bar]:bg-progreso [&::-webkit-progress-bar]:bg-progreso-fondo [&::-webkit-progress-value]:bg-progreso"
									value={fundPct}
									max={100}
									aria-label="Fondeo de la adenda"
								/>
								<p className="m-0 text-sm text-texto-secundario">
									{fundedSoFar >= requiredFunding
										? "El incremento presupuestal ya está cubierto en bóveda."
										: "El cliente debe depositar la diferencia en Bell con destino a esta adenda para que se ejecute."}
								</p>
								{irADinero && fundedSoFar < requiredFunding && (
									<button
										type="button"
										className={botonSecundario}
										onClick={irADinero}
									>
										Ir a Dinero y Bell →
									</button>
								)}
							</>
						) : (
							<p className="m-0 rounded-control bg-exito-fondo p-3.5 text-sm text-exito-texto">
								Esta adenda no requiere fondeo adicional. Se ejecutará
								automáticamente al completarse todas las firmas.
							</p>
						)}
					</section>
				</div>
			) : ops.active && ops.isBusiness ? (
				<section className={`${panel} grid gap-4 md:p-6`}>
					<div className="flex flex-wrap items-start justify-between gap-3">
						<div>
							<h2 className="m-0 font-marca text-xl font-medium text-texto">
								Proponer adenda de alcance o presupuesto
							</h2>
							<p className="mt-1 mb-0 text-sm text-texto-secundario">
								Solo los participantes afectados por el cambio tendrán que
								firmar la adenda en Stellar.
							</p>
						</div>
						<div className="flex flex-wrap gap-1.5">
							<button
								type="button"
								className={
									modo === "modificar" ? botonPrimario : botonSecundario
								}
								onClick={() => setModo("modificar")}
							>
								Ajustar entregable
							</button>
							<button
								type="button"
								className={modo === "nuevo" ? botonPrimario : botonSecundario}
								onClick={() => setModo("nuevo")}
							>
								Agregar entregable
							</button>
						</div>
					</div>

					{modo === "modificar" ? (
						<form
							className="grid gap-3.5"
							onSubmit={(event) => {
								event.preventDefault()
								const deadlineSec = amendmentDeadline
									? BigInt(
											Math.floor(new Date(amendmentDeadline).getTime() / 1000),
										)
									: null
								ops.proposeAmendment([
									{
										target: BigInt(amendmentNode),
										amount: parseUsdc(amendmentAmount),
										...(deadlineSec ? { deadline: deadlineSec } : {}),
									},
								])
							}}
						>
							<div className="grid gap-3 sm:grid-cols-3">
								<label className="grid gap-1 text-sm font-medium text-texto">
									Entregable
									<select
										className={campo}
										value={amendmentNode}
										onChange={(event) => setAmendmentNode(event.target.value)}
										required
									>
										<option value="">Selecciona un entregable</option>
										{room.deliverables
											.filter(
												(node) =>
													!["released", "cancelled"].includes(
														node.status.toLowerCase(),
													),
											)
											.map((node) => (
												<option key={node.id} value={node.id}>
													#{node.id} · {node.title}
												</option>
											))}
									</select>
								</label>
								<label className="grid gap-1 text-sm font-medium text-texto">
									Nuevo monto ({paymentAssetSymbol})
									<input
										className={campo}
										type="number"
										min="0.0000001"
										step="0.0000001"
										value={amendmentAmount}
										onChange={(event) => setAmendmentAmount(event.target.value)}
										required
									/>
								</label>
								<label className="grid gap-1 text-sm font-medium text-texto">
									Nueva fecha límite (opcional)
									<input
										className={campo}
										type="datetime-local"
										value={amendmentDeadline}
										onChange={(event) =>
											setAmendmentDeadline(event.target.value)
										}
									/>
								</label>
							</div>
							<div className="flex flex-wrap items-center justify-between gap-3">
								<span className="text-xs text-texto-secundario">
									{ops.expectedBusiness
										? "Listo para proponer con tu wallet de empresa."
										: "Conecta la wallet de empresa del proyecto para crear la adenda."}
								</span>
								<button
									type="submit"
									className={botonPrimario}
									disabled={ops.unavailable || !ops.expectedBusiness}
								>
									Crear adenda
								</button>
							</div>
						</form>
					) : (
						<form
							className="grid gap-3.5"
							onSubmit={(event) => {
								event.preventDefault()
								const deadlineSec = BigInt(
									Math.floor(new Date(nuevaFecha).getTime() / 1000),
								)
								ops.proposeAmendment([
									{
										target: null,
										payee: nuevoPayee.trim(),
										amount: parseUsdc(nuevoMonto),
										deadline: deadlineSec,
										dependencies: nuevasDeps.map((dep) => BigInt(dep)),
									},
								])
							}}
						>
							<div className="grid gap-3 sm:grid-cols-3">
								<label className="grid gap-1 text-sm font-medium text-texto">
									Wallet responsable (G...)
									<input
										className={campo}
										list="room-member-wallets"
										placeholder="G..."
										value={nuevoPayee}
										onChange={(event) => setNuevoPayee(event.target.value)}
										required
									/>
									<datalist id="room-member-wallets">
										{walletsParticipantes.map((item) => (
											<option
												key={item.wallet}
												value={item.wallet}
												label={item.etiqueta}
											/>
										))}
									</datalist>
								</label>
								<label className="grid gap-1 text-sm font-medium text-texto">
									Monto ({paymentAssetSymbol})
									<input
										className={campo}
										type="number"
										min="0.0000001"
										step="0.0000001"
										value={nuevoMonto}
										onChange={(event) => setNuevoMonto(event.target.value)}
										required
									/>
								</label>
								<label className="grid gap-1 text-sm font-medium text-texto">
									Fecha límite
									<input
										className={campo}
										type="datetime-local"
										value={nuevaFecha}
										onChange={(event) => setNuevaFecha(event.target.value)}
										required
									/>
								</label>
							</div>

							{room.deliverables.length > 0 && (
								<fieldset className="m-0 grid gap-2 border-0 p-0">
									<legend className="text-xs font-medium text-texto-secundario">
										Dependencias previas (opcional)
									</legend>
									<div className="flex flex-wrap gap-2">
										{room.deliverables.map((node) => (
											<label
												key={node.id}
												className="inline-flex cursor-pointer items-center gap-1.5 bg-fondo-niebla px-3 py-1.5 text-xs"
											>
												<input
													type="checkbox"
													checked={nuevasDeps.includes(node.id)}
													onChange={() => toggleDep(node.id)}
												/>
												<span>
													#{node.id} · {node.title}
												</span>
											</label>
										))}
									</div>
								</fieldset>
							)}

							<div className="flex justify-end">
								<button
									type="submit"
									className={botonPrimario}
									disabled={ops.unavailable || !ops.expectedBusiness}
								>
									Proponer nuevo entregable
								</button>
							</div>
						</form>
					)}
				</section>
			) : (
				<section className={`${panel} grid gap-2 md:p-6`}>
					<h2 className="m-0 font-marca text-xl font-medium text-texto">
						Adendas del proyecto
					</h2>
					<p className="m-0 text-sm text-texto-secundario">
						No hay ninguna adenda pendiente en este momento. Cuando la empresa
						proponga un cambio de alcance o presupuesto, aparecerá aquí para
						revisión y firma.
					</p>
				</section>
			)}
		</div>
	)
}
