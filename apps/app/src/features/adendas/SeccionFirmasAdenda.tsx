import type { Amendment } from "../../lib/adenda-client"
import { shortAddr } from "../../lib/adenda-format"
import {
	findActorByPublicKey,
	type TestnetActor,
} from "../../lib/testnet-signer"
import { botonPrimario, botonSecundario, panel } from "../../styles/controles"

interface Props {
	amendment: Amendment
	address: string | null | undefined
	signedSet: Set<string>
	sigCount: number
	reqSigCount: number
	sigPct: number
	canSign: boolean
	alreadySigned: boolean
	isSigning: boolean
	firstPendingActor: TestnetActor | null
	unaffectedPayees: Array<{ payee: string; label: string }>
	describeSigner: (addr: string) => string
	onSign: () => void
	onSwitchActor: (id: string, label: string) => void
}

export function SeccionFirmasAdenda({
	amendment,
	address,
	signedSet,
	sigCount,
	reqSigCount,
	sigPct,
	canSign,
	alreadySigned,
	isSigning,
	firstPendingActor,
	unaffectedPayees,
	describeSigner,
	onSign,
	onSwitchActor,
}: Props) {
	const completo = sigCount >= reqSigCount && reqSigCount > 0

	return (
		<section className={`${panel} flex min-w-0 flex-col gap-4 md:p-6`}>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h3 className="m-0 font-marca text-lg font-bold text-texto">
					1. Aprobaciones requeridas
				</h3>
				<span
					className={`rounded-control px-2.5 py-1 text-xs font-semibold tabular-nums ${
						completo
							? "bg-exito-fondo text-exito-texto"
							: "bg-fondo text-texto-secundario"
					}`}
				>
					{sigCount} / {reqSigCount} firmadas
				</span>
			</div>

			<progress
				className="block h-1.5 w-full overflow-hidden rounded-none border-0 bg-progreso-fondo text-progreso [&::-moz-progress-bar]:bg-progreso [&::-webkit-progress-bar]:bg-progreso-fondo [&::-webkit-progress-value]:bg-progreso"
				value={sigPct}
				max={100}
				aria-label="Progreso de firmas"
			/>

			<div className="grid gap-2">
				{amendment.required_signers.map((signerAddr) => {
					const isSigned = signedSet.has(signerAddr)
					const isMe = address === signerAddr
					const signerActor = findActorByPublicKey(signerAddr)
					return (
						<div
							key={signerAddr}
							className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-borde bg-fondo px-3 py-2.5"
						>
							<div className="min-w-0">
								<div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-texto">
									<span>{describeSigner(signerAddr)}</span>
									{isMe && (
										<span className="rounded-control bg-navegacion px-1.5 py-0.5 font-etiqueta text-[0.6875rem] text-texto-inverso">
											Tú
										</span>
									)}
								</div>
								<div className="font-etiqueta text-xs text-texto-secundario">
									{shortAddr(signerAddr)}
								</div>
							</div>

							<div className="flex flex-wrap items-center gap-2">
								{!isSigned && !isMe && signerActor && !amendment.executed && (
									<button
										type="button"
										className={`${botonSecundario} min-h-10 cursor-pointer px-2.5 py-1 text-xs`}
										onClick={() =>
											onSwitchActor(signerActor.id, signerActor.label)
										}
									>
										Cambiar a {signerActor.label}
									</button>
								)}
								<span
									className={`rounded-control px-2.5 py-1 text-xs font-semibold ${
										isSigned
											? "bg-exito-fondo text-exito-texto"
											: "bg-revision-fondo text-revision-texto"
									}`}
								>
									{isSigned ? "Firmado ✓" : "Pendiente"}
								</span>
							</div>
						</div>
					)
				})}
			</div>

			{unaffectedPayees.length > 0 && (
				<p className="m-0 rounded-control bg-fondo p-3 text-xs leading-relaxed text-texto-secundario">
					<strong className="text-texto">Firma selectiva:</strong> Quienes no se
					ven afectados ({unaffectedPayees.map((u) => u.label).join(", ")}) no
					necesitan firmar esta adenda.
				</p>
			)}

			<div className="mt-auto flex flex-wrap items-center gap-2 border-t border-borde pt-3">
				<button
					type="button"
					className={`${botonPrimario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
					onClick={onSign}
					disabled={!canSign || isSigning}
				>
					{isSigning
						? "Firmando…"
						: amendment.executed
							? "Adenda ya ejecutada"
							: alreadySigned
								? "Ya firmaste esta adenda ✓"
								: "Firmar adenda"}
				</button>

				{!amendment.executed &&
					!canSign &&
					!alreadySigned &&
					firstPendingActor && (
						<button
							type="button"
							className={`${botonSecundario} cursor-pointer`}
							onClick={() =>
								onSwitchActor(firstPendingActor.id, firstPendingActor.label)
							}
						>
							Cambiar a {firstPendingActor.label}
						</button>
					)}
			</div>
		</section>
	)
}
