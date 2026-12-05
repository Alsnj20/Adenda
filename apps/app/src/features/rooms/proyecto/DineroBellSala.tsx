import { paymentAssetSymbol } from "@stellar-scaffold/app-lib"
import { useState } from "react"
import { useWallet } from "../../../hooks/useWallet"
import { formatUsdc, parseUsdc, shortAddr } from "../../../lib/adenda-format"
import {
	botonPeligro,
	botonPrimario,
	botonSecundario,
	campo,
	panel,
} from "../../../styles/controles"
import { DepositPanel } from "../../empresa/DepositPanel"
import { PanelRetiroOffRamp } from "../../empresa/PanelRetiroOffRamp"
import type { Deposit, Room } from "../room-api"
import { ActionMessage } from "../room-ui"
import {
	calcularResumenProyectoSala,
	claseInsigniaEstado,
	describirWalletSala,
	ESTADOS_DEPOSITO,
	formatoMontoAsset,
	normalizarEstadoNodo,
} from "./modeloProyectoSala"
import type { RoomOperationsController } from "./useRoomOperations"

export function DineroBellSala({
	room,
	path,
	ops,
}: {
	room: Room
	path: string
	ops: RoomOperationsController
}) {
	const [funding, setFunding] = useState("")
	const [target, setTarget] = useState("0")
	const [copiado, setCopiado] = useState(false)

	const resumen = calcularResumenProyectoSala(room)
	const pending = room.pendingAmendment
	const muxed = ops.muxedAddressFor(target)
	const { address } = useWallet()
	const fondos = room.deliverables
		.filter((nodo) => nodo.payee === address)
		.reduce(
			(acc, nodo) => {
				const monto = nodo.amount ? BigInt(nodo.amount) : 0n
				switch (normalizarEstadoNodo(nodo.status)) {
					case "Approved":
						return { ...acc, porCobrar: acc.porCobrar + monto }
					case "Delivered":
					case "Disputed":
						return { ...acc, enRevision: acc.enRevision + monto }
					case "Released":
						return { ...acc, recibido: acc.recibido + monto }
					default:
						return acc
				}
			},
			{ porCobrar: 0n, enRevision: 0n, recibido: 0n },
		)

	const copiarMuxed = async () => {
		if (!muxed) return
		await navigator.clipboard?.writeText(muxed).catch(() => {})
		setCopiado(true)
		setTimeout(() => setCopiado(false), 2000)
	}

	return (
		<div className="grid gap-5">
			<ActionMessage error={ops.action.error} notice={ops.action.notice} />

			<section className={`${panel} grid gap-4 md:p-6`}>
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div>
						<h2 className="m-0 font-marca text-xl font-medium text-texto">
							Bóveda y dirección Bell (Push + Claim)
						</h2>
						<p className="mt-1 mb-0 text-sm text-texto-secundario">
							Los depósitos del cliente entran a la dirección muxed del contrato
							en Stellar Testnet y quedan vinculados a este proyecto.
						</p>
					</div>
					<span className="rounded-control bg-navegacion px-2.5 py-1 font-etiqueta text-xs text-texto-inverso">
						Cobertura {resumen.coberturaPct}%
					</span>
				</div>

				<progress
					className="block h-2 w-full overflow-hidden rounded-none border-0 bg-progreso-fondo text-progreso [&::-moz-progress-bar]:bg-progreso [&::-webkit-progress-bar]:bg-progreso-fondo [&::-webkit-progress-value]:bg-progreso"
					value={resumen.coberturaPct}
					max={100}
					aria-label="Cobertura de fondos en bóveda"
				/>

				<div className="grid gap-3 text-sm sm:grid-cols-3">
					<div className="bg-fondo-niebla p-4">
						<span className="block font-etiqueta text-[11px] text-texto-secundario uppercase">
							Comprometido
						</span>
						<strong className="mt-1 block font-marca text-lg font-normal text-texto">
							{formatoMontoAsset(resumen.presupuesto)}
						</strong>
					</div>
					<div className="bg-superficie-menta p-4">
						<span className="block font-etiqueta text-[11px] text-texto-secundario uppercase">
							Asegurado en bóveda
						</span>
						<strong className="mt-1 block font-marca text-lg font-normal text-exito-texto">
							{formatoMontoAsset(resumen.asegurado)}
						</strong>
					</div>
					<div className="bg-uva-suave/35 p-4">
						<span className="block font-etiqueta text-[11px] text-texto-secundario uppercase">
							Pendiente de fondear
						</span>
						<strong className="mt-1 block font-marca text-lg font-normal text-texto">
							{formatoMontoAsset(resumen.porFondear)}
						</strong>
					</div>
				</div>

				{muxed && (
					<div className="grid gap-2 rounded-control bg-navegacion p-4 text-texto-inverso">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<span className="font-etiqueta text-xs text-accion">
								DIRECCIÓN MUXED BELL ·{" "}
								{target === "0" ? "FONDEO INICIAL" : `ADENDA #${target}`}
							</span>
							<button
								type="button"
								onClick={() => void copiarMuxed()}
								className="min-h-8 cursor-pointer rounded-control border border-texto-inverso/20 bg-panel px-2.5 py-1 font-etiqueta text-xs text-texto-inverso hover:border-accion"
							>
								{copiado ? "Copiada" : "Copiar dirección M..."}
							</button>
						</div>
						<code className="font-etiqueta text-xs break-all text-texto-inverso/90">
							{muxed}
						</code>
					</div>
				)}
			</section>
			{room.role === "provider" && (
				<section className={`${panel} grid gap-4 md:p-6`}>
					<div>
						<h2 className="m-0 font-marca text-xl font-medium text-texto">
							Mis fondos
						</h2>
						<p className="mt-1 mb-0 text-sm text-texto-secundario">
							Tus entregables en este proyecto según tu wallet conectada.
						</p>
					</div>
					{!address ? (
						<p className="m-0 bg-fondo-niebla p-4 text-sm text-texto-secundario">
							Conecta tu wallet para ver tus fondos.
						</p>
					) : (
						<div className="grid gap-3 text-sm sm:grid-cols-3">
							<div className="bg-fondo-niebla p-4">
								<span className="block font-etiqueta text-[11px] text-texto-secundario uppercase">
									Por cobrar
								</span>
								<strong className="mt-1 block font-marca text-lg font-normal text-texto">
									{formatoMontoAsset(fondos.porCobrar)}
								</strong>
							</div>
							<div className="bg-revision-fondo p-4">
								<span className="block font-etiqueta text-[11px] text-texto-secundario uppercase">
									En revisión
								</span>
								<strong className="mt-1 block font-marca text-lg font-normal text-revision-texto">
									{formatoMontoAsset(fondos.enRevision)}
								</strong>
							</div>
							<div className="bg-superficie-menta p-4">
								<span className="block font-etiqueta text-[11px] text-texto-secundario uppercase">
									Recibido
								</span>
								<strong className="mt-1 block font-marca text-lg font-normal text-exito-texto">
									{formatoMontoAsset(fondos.recibido)}
								</strong>
							</div>
						</div>
					)}
					<p className="m-0 text-xs text-texto-secundario">
						Libera tus entregables aprobados desde la pestaña Hitos; aquí
						retiras a fiat lo recibido.
					</p>
				</section>
			)}

			<div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
				{ops.active && ops.isClient && (
					<form
						className={`${panel} grid gap-4 md:p-6`}
						onSubmit={(event) => {
							event.preventDefault()
							ops.runSigned(async (wallet) => {
								await ops.sendDeposit(wallet, target, funding)
								setFunding("")
							}, "Depósito enviado a Stellar Testnet.")
						}}
					>
						<div>
							<h3 className="m-0 font-marca text-lg font-medium text-texto">
								Depositar en Bell
							</h3>
							<p className="mt-1 mb-0 text-xs text-texto-secundario">
								Firma el depósito con tu wallet de cliente en Stellar Testnet.
							</p>
						</div>
						<label className="grid gap-1 text-sm font-medium text-texto">
							Destino
							<select
								className={campo}
								value={target}
								onChange={(event) => setTarget(event.target.value)}
							>
								<option value="0">Fondeo inicial</option>
								{pending && (
									<option value={pending.id}>Adenda {pending.id}</option>
								)}
							</select>
						</label>
						<label className="grid gap-1 text-sm font-medium text-texto">
							Monto del depósito ({paymentAssetSymbol})
							<input
								className={campo}
								type="number"
								min="0.0000001"
								step="0.0000001"
								required
								value={funding}
								onChange={(event) => setFunding(event.target.value)}
							/>
						</label>
						{!ops.expectedClient && (
							<p className="m-0 text-xs text-revision-texto">
								Conecta y vincula la wallet de cliente del alcance para firmar
								el depósito.
							</p>
						)}
						<button
							type="submit"
							className={botonPrimario}
							disabled={ops.unavailable || !ops.expectedClient}
						>
							Firmar depósito
						</button>
					</form>
				)}

				<section className={`${panel} grid gap-4 md:p-6`}>
					<div className="flex flex-wrap items-center justify-between gap-2">
						<h3 className="m-0 font-marca text-lg font-medium text-texto">
							Depósitos Bell
						</h3>
						{ops.bell.data && (
							<span
								className={`rounded-control px-2 py-0.5 font-etiqueta text-xs ${
									ops.bell.data.inSync
										? "bg-exito-fondo text-exito-texto"
										: "bg-revision-fondo text-revision-texto"
								}`}
							>
								{ops.bell.data.inSync ? "Indexador al día" : "Sincronizando…"}
							</span>
						)}
					</div>

					{ops.bell.isPending && (
						<p role="status" className="m-0 text-sm text-texto-secundario">
							Consultando depósitos en Testnet…
						</p>
					)}

					{ops.bell.data && !ops.bell.data.inSync && (
						<p
							role="status"
							className="m-0 rounded-control bg-revision-fondo p-3 text-sm text-revision-texto"
						>
							Esperando sincronización de Stellar.
						</p>
					)}

					{ops.bell.data?.canOperate && !ops.operatorConnected && (
						<p className="m-0 rounded-control bg-info-fondo p-3 text-sm text-info-texto">
							Conecta la wallet de operador de la plataforma para firmar.
						</p>
					)}

					{ops.bell.data && ops.bell.data.deposits.length === 0 && (
						<p className="m-0 bg-fondo-niebla p-4 text-sm text-texto-secundario">
							Todavía no hay depósitos Bell registrados para este proyecto.
						</p>
					)}

					{ops.bell.data && ops.bell.data.deposits.length > 0 && (
						<div className="grid gap-3">
							{ops.bell.data.deposits.map((deposit) => (
								<BellDepositCard
									key={deposit.eventId}
									deposit={deposit}
									room={room}
									canClaim={
										Boolean(ops.bell.data?.canOperate) &&
										Boolean(ops.bell.data?.inSync)
									}
									disabled={ops.unavailable || !ops.operatorConnected}
									onClaim={(allocations) =>
										ops.claimDeposit(deposit.eventId, allocations)
									}
									onRefund={() => ops.refundDeposit(deposit.eventId)}
								/>
							))}
						</div>
					)}

					{ops.bell.data?.canOperate && ops.bell.data.canClose && (
						<div className="flex flex-wrap items-center justify-between gap-3 border-0 border-t border-solid border-borde pt-4">
							<span className="text-sm text-texto-secundario">
								Todos los recibos Bell están conciliados y el proyecto puede
								cerrarse.
							</span>
							<button
								type="button"
								className={botonPrimario}
								disabled={ops.unavailable || !ops.operatorConnected}
								onClick={() => ops.closeProjectBell()}
							>
								Firmar cierre del proyecto
							</button>
						</div>
					)}
				</section>
			</div>
			<PanelRetiroOffRamp
				rol={room.role === "business" ? "empresa" : "subcontratista"}
				montoInicial="5"
			/>
			<DepositPanel
				rol={room.role === "business" ? "empresa" : "subcontratista"}
				montoInicial="5"
			/>

			{(ops.active && ops.expectedArbiter) ||
			(room.status === "completed" && (ops.isBusiness || ops.isClient)) ? (
				<section
					className={`${panel} flex flex-wrap items-center justify-between gap-3`}
				>
					{room.status === "completed" && (ops.isBusiness || ops.isClient) && (
						<a
							href={`${path}/report.pdf`}
							className={`${botonSecundario} no-underline`}
						>
							Descargar informe de cierre (PDF)
						</a>
					)}
					{ops.active && ops.expectedArbiter && (
						<button
							type="button"
							className={botonPeligro}
							disabled={ops.unavailable}
							onClick={() => {
								if (
									window.confirm(
										"¿Cancelar el proyecto y liquidar el saldo según el contrato?",
									)
								) {
									ops.cancelAsArbiter()
								}
							}}
						>
							Cancelar proyecto como árbitro
						</button>
					)}
				</section>
			) : null}
		</div>
	)
}

function BellDepositCard({
	deposit,
	room,
	canClaim,
	disabled,
	onClaim,
	onRefund,
}: {
	deposit: Deposit
	room: Room
	canClaim: boolean
	disabled: boolean
	onClaim: (allocations?: { nodeId: string; amountStroops: string }[]) => void
	onRefund: () => void
}) {
	const [splits, setSplits] = useState<Record<string, string>>({})
	const genesis = deposit.amendmentId === "0"
	const statusLower = deposit.status.toLowerCase()
	const actionable =
		canClaim &&
		room.status === "active" &&
		["detected", "pending", "ready"].includes(statusLower)
	const refundable = canClaim && ["detected", "review"].includes(statusLower)

	return (
		<form
			className="grid gap-3 bg-fondo-niebla p-4 text-sm"
			onSubmit={(event) => {
				event.preventDefault()
				const allocations = Object.entries(splits)
					.filter(([, amount]) => amount !== "" && Number(amount) > 0)
					.map(([nodeId, amount]) => ({
						nodeId,
						amountStroops: parseUsdc(amount).toString(),
					}))
				onClaim(genesis ? allocations : undefined)
			}}
		>
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="grid gap-0.5">
					<strong className="font-etiqueta text-base text-texto">
						{formatUsdc(BigInt(deposit.amountStroops))} {paymentAssetSymbol}
					</strong>
					<span className="font-etiqueta text-xs text-texto-secundario">
						De {describirWalletSala(room, deposit.sender)} ·{" "}
						{genesis ? "Fondeo inicial" : `Adenda #${deposit.amendmentId}`}
					</span>
					{deposit.txHash && (
						<span className="font-etiqueta text-[0.7rem] text-texto-secundario">
							Tx {shortAddr(deposit.txHash)} · Ledger {deposit.ledger}
						</span>
					)}
				</div>
				<span
					className={`rounded-control px-2 py-0.5 font-etiqueta text-xs font-medium ${claseInsigniaEstado(deposit.status)}`}
				>
					{ESTADOS_DEPOSITO[statusLower] ?? deposit.status}
				</span>
			</div>

			{actionable && (
				<div className="grid gap-2.5 border-0 border-t border-solid border-borde pt-3">
					{genesis &&
						room.deliverables
							.filter((node) =>
								["draft", "funded"].includes(node.status.toLowerCase()),
							)
							.map((node) => (
								<label
									key={node.id}
									className="grid gap-1 text-xs font-medium text-texto"
								>
									Asignar a {node.title} ({paymentAssetSymbol})
									<input
										className={campo}
										type="number"
										min="0"
										step="0.0000001"
										value={splits[node.id] || ""}
										onChange={(event) =>
											setSplits({ ...splits, [node.id]: event.target.value })
										}
									/>
								</label>
							))}
					<div className="flex flex-wrap gap-2">
						<button type="submit" className={botonPrimario} disabled={disabled}>
							Firmar acreditación
						</button>
						{refundable && (
							<button
								type="button"
								className={botonPeligro}
								disabled={disabled}
								onClick={() => {
									if (
										!window.confirm(
											"¿Devolver este depósito a la wallet que lo envió?",
										)
									) {
										return
									}
									onRefund()
								}}
							>
								Firmar devolución
							</button>
						)}
					</div>
				</div>
			)}

			{!actionable && refundable && (
				<div className="flex flex-wrap gap-2 border-0 border-t border-solid border-borde pt-3">
					<button
						type="button"
						className={botonPeligro}
						disabled={disabled}
						onClick={() => {
							if (
								!window.confirm(
									"¿Devolver este depósito a la wallet que lo envió?",
								)
							) {
								return
							}
							onRefund()
						}}
					>
						Firmar devolución
					</button>
				</div>
			)}
		</form>
	)
}
