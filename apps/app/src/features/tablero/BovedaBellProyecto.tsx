import type { FormEvent } from "react"
import type { ProjectRole } from "../../hooks/useRole"
import { formatUsdc } from "../../lib/adenda-format"
import type { TestnetActor } from "../../lib/testnet-signer"
import { botonPrimario, campo } from "../../styles/controles"
import { stroopsToInputString } from "./useTableroProyecto"

interface Props {
	muxedAddress: string | null
	depositsCount: number
	totalDetectedAmount: bigint
	totalDraftDeficit: bigint
	unallocatedVault: bigint
	role: ProjectRole
	busyAction: string | null
	pushAmountInput: string
	funderActor: TestnetActor | null
	bellOperatorActor: TestnetActor | null
	onPushAmountChange: (value: string) => void
	onCopyBell: () => void
	onPushUsdc: (e: FormEvent) => void
	onSwitchActor: (id: string, label: string) => void
}

export function BovedaBellProyecto({
	muxedAddress,
	depositsCount,
	totalDetectedAmount,
	totalDraftDeficit,
	unallocatedVault,
	role,
	busyAction,
	pushAmountInput,
	funderActor,
	bellOperatorActor,
	onPushAmountChange,
	onCopyBell,
	onPushUsdc,
	onSwitchActor,
}: Props) {
	return (
		<section
			className="grid gap-3 rounded-panel border-s-4 border-accion bg-panel p-4 text-texto-inverso md:p-6"
			aria-label="Fondeo Bell del proyecto"
		>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<p className="m-0 font-etiqueta text-[0.6875rem] tracking-wide text-texto-inverso-suave uppercase">
						Bóveda Genesis Bell
					</p>
					<h2 className="mt-1 mb-0 font-marca text-lg font-bold text-texto-inverso">
						Fondeo del proyecto (W…)
					</h2>
					<p className="mt-1 mb-0 text-sm text-texto-inverso-suave tabular-nums">
						Faltante por fondear:{" "}
						<strong className="text-texto-inverso">
							{formatUsdc(totalDraftDeficit, { compact: true })}
						</strong>{" "}
						· Depósitos detectados:{" "}
						<strong className="text-texto-inverso">{depositsCount}</strong> (
						{formatUsdc(totalDetectedAmount, { compact: true })})
					</p>
				</div>

				{muxedAddress && (
					<button
						type="button"
						className={`${botonPrimario} cursor-pointer`}
						onClick={onCopyBell}
					>
						Copiar W…
					</button>
				)}
			</div>

			<div className="rounded-control border border-white/15 bg-navegacion p-3 font-etiqueta text-xs leading-relaxed text-texto-inverso wrap-anywhere">
				{muxedAddress || "Dirección Bell W… no disponible"}
			</div>

			{role.isFunder && muxedAddress ? (
				<form
					onSubmit={onPushUsdc}
					className="flex flex-col gap-2 sm:flex-row sm:items-center"
				>
					<input
						type="text"
						inputMode="decimal"
						className={`${campo} w-full sm:max-w-56`}
						value={pushAmountInput}
						onChange={(e) => onPushAmountChange(e.target.value)}
						placeholder={
							totalDraftDeficit > 0n
								? stroopsToInputString(totalDraftDeficit)
								: "Monto USDC"
						}
						aria-label="Monto USDC a enviar a dirección W"
						disabled={Boolean(busyAction)}
					/>
					<button
						type="submit"
						className={`${botonPrimario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
						disabled={Boolean(busyAction)}
					>
						{busyAction === "push-genesis"
							? "Enviando USDC…"
							: "Enviar USDC a W…"}
					</button>
				</form>
			) : (
				<div className="flex flex-wrap items-center gap-2">
					<span className="text-sm text-texto-inverso-suave">
						{role.canClaim && unallocatedVault > 0n
							? `Hay ${formatUsdc(unallocatedVault, { compact: true })} disponibles en la bóveda: usa Confirmar depósito Bell en la lista de entregables.`
							: "Envía USDC como Cliente a esta dirección W… o cambia al Operador Bell para confirmar un depósito."}
					</span>
					{!role.isFunder && funderActor && (
						<button
							type="button"
							className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control border border-white/25 bg-navegacion px-3 py-2 text-xs font-semibold text-texto-inverso hover:bg-navegacion/80"
							onClick={() => onSwitchActor(funderActor.id, funderActor.label)}
						>
							Cambiar a {funderActor.label}
						</button>
					)}
					{unallocatedVault > 0n && !role.canClaim && bellOperatorActor && (
						<button
							type="button"
							className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control border border-white/25 bg-navegacion px-3 py-2 text-xs font-semibold text-texto-inverso hover:bg-navegacion/80"
							onClick={() =>
								onSwitchActor(bellOperatorActor.id, bellOperatorActor.label)
							}
						>
							Cambiar a PM / Operador Bell
						</button>
					)}
				</div>
			)}
		</section>
	)
}
