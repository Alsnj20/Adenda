import { useEffect } from "react"
import type { ProjectRole } from "../../hooks/useRole"
import { formatUsdc } from "../../lib/adenda-format"
import { botonSecundario } from "../../styles/controles"

interface CancelPreview {
	toPay: bigint
	approvedCount: number
	toRefund: bigint
	cancelCount: number
}

interface Props {
	role: ProjectRole
	busyAction: string | null
	preview: CancelPreview
	onClose: () => void
	onConfirm: (byArbiter: boolean) => void
}

export function ModalCancelarProyecto({
	role,
	busyAction,
	preview,
	onClose,
	onConfirm,
}: Props) {
	const isCancelling =
		busyAction === "cancel-arbiter" || busyAction === "cancel-2of2"

	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape" && !isCancelling) onClose()
		}
		window.addEventListener("keydown", onKeyDown)
		return () => window.removeEventListener("keydown", onKeyDown)
	}, [isCancelling, onClose])

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-navegacion/60 p-4"
			onClick={() => {
				if (!isCancelling) onClose()
			}}
			role="presentation"
		>
			<div
				className="grid w-full max-w-lg gap-4 rounded-panel border border-borde bg-superficie p-5 text-texto shadow-xl md:p-6"
				onClick={(e) => e.stopPropagation()}
				role="dialog"
				aria-modal="true"
				aria-labelledby="cancel-modal-title"
			>
				<div>
					<h2
						id="cancel-modal-title"
						className="m-0 font-marca text-xl font-bold text-texto"
					>
						Confirmar cancelación del proyecto
					</h2>
					<p className="mt-2 mb-0 text-sm text-texto-secundario">
						Esta acción es irreversible on-chain. El contrato liquidará los
						nodos aprobados y devolverá al Funder los fondos bloqueados de nodos
						pendientes.
					</p>
				</div>

				<div className="grid gap-2 rounded-panel border border-riesgo-texto/20 bg-riesgo-fondo p-4 text-sm text-riesgo-texto tabular-nums">
					<div>
						<strong>Pago a proveedores (Approved):</strong>{" "}
						{formatUsdc(preview.toPay)} ({preview.approvedCount} nodo
						{preview.approvedCount === 1 ? "" : "s"})
					</div>
					<div>
						<strong>Reembolso al Funder (pendientes):</strong>{" "}
						{formatUsdc(preview.toRefund)} ({preview.cancelCount} nodo
						{preview.cancelCount === 1 ? "" : "s"})
					</div>
				</div>

				<div className="flex flex-wrap justify-end gap-2 pt-1">
					<button
						type="button"
						className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
						onClick={onClose}
						disabled={isCancelling}
					>
						Volver
					</button>
					{role.canCancelAsArbiter && (
						<button
							type="button"
							className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control border border-transparent bg-riesgo-texto px-4 py-2 text-sm font-semibold text-texto-inverso hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55"
							onClick={() => onConfirm(true)}
							disabled={isCancelling}
						>
							{busyAction === "cancel-arbiter"
								? "Cancelando como Árbitro…"
								: "Cancelar como Árbitro"}
						</button>
					)}
					{role.canCancel2of2 && (
						<button
							type="button"
							className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control border border-transparent bg-riesgo-texto px-4 py-2 text-sm font-semibold text-texto-inverso hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55"
							onClick={() => onConfirm(false)}
							disabled={isCancelling}
						>
							{busyAction === "cancel-2of2"
								? "Firmando 2-de-2…"
								: "Cancelar 2-de-2 (PM + Cliente)"}
						</button>
					)}
				</div>
			</div>
		</div>
	)
}
