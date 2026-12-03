import { type BellPushDeposit } from "../../lib/adenda-bell"
import { type Amendment, type Project } from "../../lib/adenda-client"
import { formatUsdc, shortAddr } from "../../lib/adenda-format"
import {
	type TestnetActor,
	findActorByPublicKey,
} from "../../lib/testnet-signer"
import {
	botonPrimario,
	botonSecundario,
	campo,
	panel,
} from "../../styles/controles"

interface Props {
	project: Project
	amendment: Amendment
	address: string | null | undefined
	canClaim: boolean
	muxedAddress: string
	muxId: bigint
	remainingFunding: bigint
	unallocatedVault: bigint
	fundingPct: number
	pushAmountStr: string
	claimAmountStr: string
	isPushing: boolean
	isClaiming: boolean
	copiedMux: boolean
	lastPushTxHash: string | null
	deposits: BellPushDeposit[]
	totalDetectedAmount: bigint
	isWatchingBell: boolean
	funderActor: TestnetActor | null
	bellOperatorActor: TestnetActor | null
	onPushAmountChange: (v: string) => void
	onClaimAmountChange: (v: string) => void
	onCopyMux: () => void
	onPushDeposit: () => void
	onClaimPush: () => void
	onSwitchActor: (id: string, label: string) => void
}

export function SeccionFondeoAdenda({
	project,
	amendment,
	address,
	canClaim,
	muxedAddress,
	muxId,
	remainingFunding,
	unallocatedVault,
	fundingPct,
	pushAmountStr,
	claimAmountStr,
	isPushing,
	isClaiming,
	copiedMux,
	lastPushTxHash,
	deposits,
	totalDetectedAmount,
	isWatchingBell,
	funderActor,
	bellOperatorActor,
	onPushAmountChange,
	onClaimAmountChange,
	onCopyMux,
	onPushDeposit,
	onClaimPush,
	onSwitchActor,
}: Props) {
	return (
		<section className={`${panel} grid min-w-0 gap-4 md:p-6`}>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h3 className="m-0 font-marca text-lg font-bold text-texto">
					2. Fondo del cambio (Bóveda Bell)
				</h3>
				<span
					className={`rounded-control px-2.5 py-1 text-xs font-semibold tabular-nums ${
						remainingFunding === 0n
							? "bg-exito-fondo text-exito-texto"
							: "bg-fondo text-texto-secundario"
					}`}
				>
					{formatUsdc(amendment.funded_so_far, { compact: true })} /{" "}
					{formatUsdc(amendment.required_funding, { compact: true })}
				</span>
			</div>

			<progress
				className="block h-1.5 w-full overflow-hidden rounded-full border-0 bg-progreso-fondo text-progreso [&::-moz-progress-bar]:bg-progreso [&::-webkit-progress-bar]:bg-progreso-fondo [&::-webkit-progress-value]:bg-progreso"
				value={fundingPct}
				max={100}
				aria-label="Progreso de fondeo"
			/>

			<p className="m-0 text-sm text-texto-secundario tabular-nums">
				{remainingFunding > 0n ? (
					<>
						Restante por fondear:{" "}
						<strong className="text-texto">
							{formatUsdc(remainingFunding)}
						</strong>
					</>
				) : (
					<strong className="text-exito-texto">Fondeo cubierto al 100%.</strong>
				)}
			</p>

			{/* Dark Bell box inspired by bf9nx */}
			<div className="grid gap-3 rounded-panel border-s-4 border-accion bg-panel p-4 text-texto-inverso">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<span className="font-etiqueta text-[0.6875rem] tracking-wide text-texto-inverso-suave uppercase">
						Fondo del cambio · ID #{muxId.toString()}
					</span>
					<button
						type="button"
						className={`${botonPrimario} min-h-10 cursor-pointer px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-55`}
						onClick={onCopyMux}
						disabled={!muxedAddress}
					>
						{copiedMux ? "Copiada ✓" : "Copiar W…"}
					</button>
				</div>
				<div className="rounded-control border border-white/15 bg-navegacion p-3 font-etiqueta text-xs leading-relaxed text-texto-inverso wrap-anywhere">
					{muxedAddress || "Dirección Bell no disponible"}
				</div>
				<p className="m-0 text-xs leading-relaxed text-texto-inverso-suave">
					Esta dirección{" "}
					<code className="rounded bg-navegacion px-1 py-0.5 font-etiqueta text-texto-inverso">
						W…
					</code>{" "}
					identifica automáticamente los depósitos USDC de esta adenda dentro de
					la bóveda compartida.
				</p>
			</div>

			{/* Step A */}
			<div className="grid gap-2.5 rounded-panel border border-borde bg-fondo p-3.5">
				<h4 className="m-0 flex items-center gap-2 text-sm font-bold text-texto">
					<span className="inline-flex size-5 items-center justify-center rounded-full bg-navegacion font-etiqueta text-xs text-texto-inverso">
						A
					</span>
					Enviar USDC a la dirección Bell (W…)
				</h4>
				<div className="flex flex-col gap-2 sm:flex-row">
					<input
						type="text"
						inputMode="decimal"
						className={`${campo} w-full sm:flex-1`}
						value={pushAmountStr}
						onChange={(e) => onPushAmountChange(e.target.value)}
						placeholder="2000"
						disabled={isPushing || amendment.executed}
						aria-label="Monto USDC a enviar a W…"
					/>
					<button
						type="button"
						className={`${botonPrimario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
						onClick={onPushDeposit}
						disabled={
							isPushing || amendment.executed || !address || !muxedAddress
						}
					>
						{isPushing ? "Enviando USDC…" : "Enviar USDC a W…"}
					</button>
				</div>
				{!amendment.executed &&
					remainingFunding > 0n &&
					address !== project.funder &&
					funderActor && (
						<button
							type="button"
							className={`${botonSecundario} w-fit cursor-pointer`}
							onClick={() => onSwitchActor(funderActor.id, funderActor.label)}
						>
							Cambiar a {funderActor.label}
						</button>
					)}
				{lastPushTxHash && (
					<p className="m-0 text-xs text-texto-secundario">
						Último depósito:{" "}
						<a
							className="font-semibold text-texto underline"
							href={`https://stellar.expert/explorer/testnet/tx/${lastPushTxHash}`}
							target="_blank"
							rel="noreferrer"
						>
							Ver transacción ({shortAddr(lastPushTxHash)}) ↗
						</a>
					</p>
				)}
			</div>

			{/* Step B */}
			<div className="grid gap-2 rounded-panel border border-borde bg-fondo p-3.5">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h4 className="m-0 flex items-center gap-2 text-sm font-bold text-texto">
						<span className="inline-flex size-5 items-center justify-center rounded-full bg-navegacion font-etiqueta text-xs text-texto-inverso">
							B
						</span>
						Depósitos detectados en vivo
					</h4>
					<span className="text-xs text-texto-secundario tabular-nums">
						{isWatchingBell ? "Consultando…" : "Cada 6s"} ·{" "}
						<strong className="text-texto">
							{formatUsdc(totalDetectedAmount)}
						</strong>
					</span>
				</div>

				{deposits.length === 0 ? (
					<p className="m-0 text-xs text-texto-secundario">
						Aún no se detectan depósitos USDC recientes hacia esta adenda.
					</p>
				) : (
					<div className="grid gap-1.5">
						{deposits.map((dep) => (
							<div
								key={dep.id}
								className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-borde bg-superficie px-3 py-2 text-xs"
							>
								<span className="tabular-nums">
									<strong className="text-exito-texto">
										+{formatUsdc(dep.amount)}
									</strong>{" "}
									de{" "}
									{findActorByPublicKey(dep.from)?.label ?? shortAddr(dep.from)}{" "}
									· Ledger #{dep.ledger}
								</span>
								<a
									className="font-semibold text-texto underline"
									href={`https://stellar.expert/explorer/testnet/tx/${dep.txHash}`}
									target="_blank"
									rel="noreferrer"
								>
									Ver tx ↗
								</a>
							</div>
						))}
					</div>
				)}
			</div>

			{/* Step C */}
			<div className="grid gap-2.5 rounded-panel border border-borde bg-fondo p-3.5">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h4 className="m-0 flex items-center gap-2 text-sm font-bold text-texto">
						<span className="inline-flex size-5 items-center justify-center rounded-full bg-navegacion font-etiqueta text-xs text-texto-inverso">
							C
						</span>
						Confirmar depósito Bell (Operador Bell)
					</h4>
					<span className="text-xs text-texto-secundario tabular-nums">
						Disponible:{" "}
						<strong className="text-texto">
							{formatUsdc(unallocatedVault)}
						</strong>
					</span>
				</div>

				<div className="flex flex-col gap-2 sm:flex-row">
					<input
						type="text"
						inputMode="decimal"
						className={`${campo} w-full sm:flex-1`}
						value={claimAmountStr}
						onChange={(e) => onClaimAmountChange(e.target.value)}
						placeholder="2000"
						disabled={
							isClaiming || amendment.executed || remainingFunding === 0n
						}
						aria-label="Monto USDC a confirmar para la adenda"
					/>
					<button
						type="button"
						className={`${botonPrimario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
						onClick={onClaimPush}
						disabled={
							isClaiming ||
							amendment.executed ||
							remainingFunding === 0n ||
							!canClaim
						}
						title={
							!canClaim ? "Requiere actuar como PM / Operador Bell" : undefined
						}
					>
						{isClaiming ? "Confirmando…" : "Confirmar depósito Bell"}
					</button>
				</div>

				{!canClaim && !amendment.executed && bellOperatorActor && (
					<button
						type="button"
						className={`${botonSecundario} w-fit cursor-pointer`}
						onClick={() =>
							onSwitchActor(bellOperatorActor.id, bellOperatorActor.label)
						}
					>
						Cambiar a PM / Operador Bell
					</button>
				)}
			</div>
		</section>
	)
}
