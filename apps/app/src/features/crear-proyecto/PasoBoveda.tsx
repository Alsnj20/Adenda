import type { RefObject } from "react"
import { botonPrimario, panel } from "../../styles/controles"

interface Props {
	headingRef: RefObject<HTMLHeadingElement | null>
	createdProjectId: bigint
	genesisBellAddress: string | null
	onCopyBell: () => void
	onOpenBoard: () => void
}

export function PasoBoveda({
	headingRef,
	createdProjectId,
	genesisBellAddress,
	onCopyBell,
	onOpenBoard,
}: Props) {
	return (
		<section
			className={`${panel} grid min-w-0 gap-4 md:p-6`}
			aria-labelledby="paso-3-titulo"
		>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2
						id="paso-3-titulo"
						ref={headingRef}
						tabIndex={-1}
						className="m-0 font-marca text-xl leading-snug font-bold text-texto"
					>
						¡Proyecto #{createdProjectId.toString()} listo!
					</h2>
					<p className="mt-1 mb-0 text-sm text-texto-secundario">
						Comparte la dirección <strong>Genesis Bell</strong> con el Cliente /
						Funder para fondear el presupuesto inicial en USDC.
					</p>
				</div>
				<span className="inline-flex items-center rounded-control bg-exito-fondo px-3 py-1 text-xs font-semibold text-exito-texto">
					On-chain v1
				</span>
			</div>

			<div className="grid gap-3 rounded-panel border-s-4 border-accion bg-panel p-4 text-texto-inverso md:p-6">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div>
						<p className="m-0 font-etiqueta text-[0.6875rem] tracking-wide text-texto-inverso-suave uppercase">
							Bóveda Genesis Bell
						</p>
						<h3 className="mt-1 mb-0 font-marca text-lg font-bold text-texto-inverso">
							Dirección W(pid={createdProjectId.toString()}, aid=0)
						</h3>
					</div>
					{genesisBellAddress && (
						<button
							type="button"
							className={`${botonPrimario} cursor-pointer`}
							onClick={onCopyBell}
						>
							Copiar dirección W…
						</button>
					)}
				</div>

				<div className="rounded-control border border-white/15 bg-navegacion p-3 font-etiqueta text-xs leading-relaxed text-texto-inverso wrap-anywhere">
					{genesisBellAddress ||
						"Configura PUBLIC_ADENDA_CONTRACT_ID para derivar la dirección W…"}
				</div>

				<p className="m-0 text-sm leading-relaxed text-texto-inverso-suave">
					El cliente envía USDC directamente a esta dirección muxed (Push) y el
					PM reclama los depósitos hacia cada entregable desde el tablero
					(Claim).
				</p>
			</div>

			<div className="flex flex-col-reverse gap-2 border-t border-borde pt-3 md:flex-row md:items-center md:justify-end">
				<button
					type="button"
					className={`${botonPrimario} cursor-pointer`}
					onClick={onOpenBoard}
				>
					Abrir tablero del Proyecto #{createdProjectId.toString()} →
				</button>
			</div>
		</section>
	)
}
