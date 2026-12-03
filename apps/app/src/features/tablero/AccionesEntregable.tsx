import { type ProjectRole } from "../../hooks/useRole"
import { type NodeView } from "../../lib/adenda-client"
import { formatUsdc } from "../../lib/adenda-format"
import { type TestnetActor } from "../../lib/testnet-signer"
import { botonPrimario, botonSecundario } from "../../styles/controles"

const btnSm =
	"min-h-10 px-3 py-1.5 text-xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-55"
const btnExito =
	"inline-flex min-h-10 cursor-pointer items-center justify-center rounded-control border border-transparent bg-exito-fondo px-3 py-1.5 text-xs font-semibold text-exito-texto hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55"
const btnPeligro =
	"inline-flex min-h-10 cursor-pointer items-center justify-center rounded-control border border-transparent bg-riesgo-fondo px-3 py-1.5 text-xs font-semibold text-riesgo-texto hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55"
const btnCambiar = `${botonSecundario} ${btnSm}`

interface Props {
	node: NodeView
	role: ProjectRole
	isMyNode: boolean
	isBusy: boolean
	busyAction?: string | null
	isClaimableState: boolean
	claimAmount: bigint
	isFundedReady: boolean
	isDelivered: boolean
	isDisputed: boolean
	reviewExpired: boolean
	payeeActor: TestnetActor | null
	funderActor: TestnetActor | null
	arbiterActor: TestnetActor | null
	bellOperatorActor: TestnetActor | null
	onSwitchActor: (id: string, label: string) => void
	onClaimDeposit: (node: NodeView, claimAmount: bigint) => Promise<void>
	onApproveNode: (node: NodeView) => Promise<void>
	onReleaseBatch: (nodeIds: bigint[]) => Promise<void>
	onSubmitDelivery?: (node: NodeView, isRedelivery: boolean) => Promise<void>
	onFinalizeDelivery?: (node: NodeView) => Promise<void>
	onPromptDispute: () => void
	onResolveDispute?: (node: NodeView, approve: boolean) => Promise<void>
}

export function AccionesEntregable({
	node,
	role,
	isMyNode,
	isBusy,
	busyAction,
	isClaimableState,
	claimAmount,
	isFundedReady,
	isDelivered,
	isDisputed,
	reviewExpired,
	payeeActor,
	funderActor,
	arbiterActor,
	bellOperatorActor,
	onSwitchActor,
	onClaimDeposit,
	onApproveNode,
	onReleaseBatch,
	onSubmitDelivery,
	onFinalizeDelivery,
	onPromptDispute,
	onResolveDispute,
}: Props) {
	const idStr = node.id.toString()
	const canAutoFinalize = Boolean(isDelivered && reviewExpired)
	const sinAcciones =
		!isClaimableState &&
		!isFundedReady &&
		!isDelivered &&
		!isDisputed &&
		node.status !== "Approved"

	if (sinAcciones) {
		return <span className="text-xs text-texto-secundario">—</span>
	}

	return (
		<div className="flex flex-wrap items-start gap-1.5">
			{isClaimableState &&
				(role.canClaim ? (
					<button
						type="button"
						className={`${botonPrimario} ${btnSm}`}
						disabled={isBusy}
						onClick={() => void onClaimDeposit(node, claimAmount)}
					>
						{busyAction === `claim-${idStr}`
							? "Confirmando…"
							: `Confirmar depósito (${formatUsdc(claimAmount, { compact: true })})`}
					</button>
				) : bellOperatorActor ? (
					<button
						type="button"
						className={btnCambiar}
						onClick={() =>
							onSwitchActor(bellOperatorActor.id, bellOperatorActor.label)
						}
					>
						Cambiar a Operador Bell
					</button>
				) : (
					<span className="text-xs text-texto-secundario">
						Solo el Operador Bell puede confirmar el depósito
					</span>
				))}

			{isFundedReady && (
				<>
					{onSubmitDelivery &&
						(isMyNode ? (
							<button
								type="button"
								className={`${botonPrimario} ${btnSm}`}
								disabled={isBusy}
								onClick={() => void onSubmitDelivery(node, false)}
							>
								{busyAction === `deliver-${idStr}`
									? "Entregando…"
									: "Marcar entregado"}
							</button>
						) : payeeActor ? (
							<button
								type="button"
								className={btnCambiar}
								onClick={() => onSwitchActor(payeeActor.id, payeeActor.label)}
							>
								Cambiar a {payeeActor.label}
							</button>
						) : null)}

					{role.canApprove ? (
						<button
							type="button"
							className={btnExito}
							disabled={isBusy}
							onClick={() => void onApproveNode(node)}
						>
							{busyAction === `approve-${idStr}`
								? "Guardando…"
								: "Dar visto bueno"}
						</button>
					) : funderActor ? (
						<button
							type="button"
							className={btnCambiar}
							onClick={() => onSwitchActor(funderActor.id, funderActor.label)}
						>
							Cambiar a {funderActor.label}
						</button>
					) : (
						<span className="text-xs text-texto-secundario">
							El Cliente confirma que el entregable está listo
						</span>
					)}
				</>
			)}

			{isDelivered && (
				<>
					{role.isFunder ? (
						<>
							<button
								type="button"
								className={btnExito}
								disabled={isBusy}
								onClick={() => void onApproveNode(node)}
							>
								{busyAction === `approve-${idStr}`
									? "Guardando…"
									: "Dar visto bueno"}
							</button>
							{!reviewExpired && (
								<button
									type="button"
									className={btnPeligro}
									disabled={isBusy}
									onClick={onPromptDispute}
								>
									{busyAction === `dispute-${idStr}`
										? "Objetando…"
										: "Objetar entrega"}
								</button>
							)}
						</>
					) : funderActor ? (
						<button
							type="button"
							className={btnCambiar}
							onClick={() => onSwitchActor(funderActor.id, funderActor.label)}
						>
							Cambiar a {funderActor.label}
						</button>
					) : null}

					{canAutoFinalize && onFinalizeDelivery && (
						<button
							type="button"
							className={btnExito}
							disabled={isBusy}
							onClick={() => void onFinalizeDelivery(node)}
						>
							{busyAction === `finalize-${idStr}`
								? "Auto-aprobando…"
								: "Auto-aprobar (7d)"}
						</button>
					)}
				</>
			)}

			{isDisputed && (
				<>
					{onSubmitDelivery &&
						(isMyNode ? (
							<button
								type="button"
								className={`${botonPrimario} ${btnSm}`}
								disabled={isBusy}
								onClick={() => void onSubmitDelivery(node, true)}
							>
								{busyAction === `deliver-${idStr}`
									? "Re-entregando…"
									: "Re-entregar corregido"}
							</button>
						) : payeeActor ? (
							<button
								type="button"
								className={btnCambiar}
								onClick={() => onSwitchActor(payeeActor.id, payeeActor.label)}
							>
								Cambiar a {payeeActor.label}
							</button>
						) : null)}

					{role.isFunder ? (
						<button
							type="button"
							className={btnExito}
							disabled={isBusy}
							onClick={() => void onApproveNode(node)}
						>
							{busyAction === `approve-${idStr}`
								? "Guardando…"
								: "Dar visto bueno"}
						</button>
					) : funderActor ? (
						<button
							type="button"
							className={btnCambiar}
							onClick={() => onSwitchActor(funderActor.id, funderActor.label)}
						>
							Cambiar a {funderActor.label}
						</button>
					) : null}

					{onResolveDispute &&
						(role.isArbiter ? (
							<>
								<button
									type="button"
									className={btnExito}
									disabled={isBusy}
									onClick={() => void onResolveDispute(node, true)}
								>
									{busyAction === `resolve-${idStr}`
										? "Resolviendo…"
										: "Aprobar"}
								</button>
								<button
									type="button"
									className={btnPeligro}
									disabled={isBusy}
									onClick={() => void onResolveDispute(node, false)}
								>
									{busyAction === `resolve-${idStr}`
										? "Resolviendo…"
										: "Devolver a fondeado"}
								</button>
							</>
						) : arbiterActor ? (
							<button
								type="button"
								className={btnCambiar}
								onClick={() =>
									onSwitchActor(arbiterActor.id, arbiterActor.label)
								}
							>
								Cambiar a {arbiterActor.label}
							</button>
						) : null)}
				</>
			)}

			{node.status === "Approved" && (
				<button
					type="button"
					className={`${botonPrimario} ${btnSm}`}
					disabled={isBusy || !role.canRelease}
					onClick={() => void onReleaseBatch([node.id])}
				>
					{busyAction === "release-batch" ? "Cobrando…" : "Cobrar"}
				</button>
			)}
		</div>
	)
}
