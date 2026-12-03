import { type FC } from "react"
import { SeccionFirmasAdenda } from "../features/adendas/SeccionFirmasAdenda"
import { SeccionFondeoAdenda } from "../features/adendas/SeccionFondeoAdenda"
import { usePanelAdenda } from "../features/adendas/usePanelAdenda"
import {
	type Amendment,
	type Project,
	type ProjectDashboard,
} from "../lib/adenda-client"
import { botonPrimario } from "../styles/controles"

export interface SignFundPanelProps {
	projectId: bigint
	amendmentId: bigint
	project: Project
	dashboard: ProjectDashboard
	amendment: Amendment
	muxedAddress: string
	onMutated: () => void
}

export const SignFundPanel: FC<SignFundPanelProps> = (props) => {
	const p = usePanelAdenda(props)

	return (
		<div className="grid gap-4">
			{p.nextStep && (
				<div
					className="flex flex-col gap-3 rounded-panel border-s-4 border-accion bg-panel px-4 py-3.5 text-texto-inverso md:flex-row md:items-center md:justify-between"
					role="status"
				>
					<div>
						<p className="m-0 font-etiqueta text-[0.6875rem] tracking-wide text-texto-inverso-suave uppercase">
							Siguiente paso
						</p>
						<p className="mt-1 mb-0 text-sm font-semibold text-texto-inverso">
							{p.nextStep.text}
						</p>
					</div>
					{p.nextStep.actionLabel && p.nextStep.onAction && (
						<button
							type="button"
							className={`${botonPrimario} shrink-0 self-start cursor-pointer md:self-center disabled:cursor-not-allowed disabled:opacity-55`}
							onClick={p.nextStep.onAction}
							disabled={p.nextStep.disabled}
						>
							{p.nextStep.actionLabel}
						</button>
					)}
				</div>
			)}

			{(p.justActivated || props.amendment.executed) && (
				<div
					className="rounded-panel border border-exito-texto/25 bg-exito-fondo px-4 py-3.5 text-exito-texto"
					role="status"
				>
					<h3 className="m-0 font-marca text-base font-bold">
						{p.justActivated ? "¡Nueva versión activada!" : "Adenda ejecutada"}{" "}
						· Proyecto en v{props.project.version.toString()}
					</h3>
					<p className="mt-1 mb-0 text-sm">
						Todas las firmas requeridas y el depósito Bell fueron completados.
						Los entregables del proyecto ya reflejan la nueva versión.
					</p>
				</div>
			)}

			{p.actionError && (
				<div
					className="rounded-panel border border-riesgo-texto/20 bg-riesgo-fondo px-4 py-3 text-sm font-medium text-riesgo-texto"
					role="alert"
				>
					{p.actionError}
				</div>
			)}

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<SeccionFirmasAdenda
					amendment={props.amendment}
					address={p.address}
					signedSet={p.signedSet}
					sigCount={p.sigCount}
					reqSigCount={p.reqSigCount}
					sigPct={p.sigPct}
					canSign={p.canSign}
					alreadySigned={p.alreadySigned}
					isSigning={p.isSigning}
					firstPendingActor={p.firstPendingActor}
					unaffectedPayees={p.unaffectedPayees}
					describeSigner={p.describeSigner}
					onSign={() => void p.handleSign()}
					onSwitchActor={p.handleSwitchActor}
				/>

				<SeccionFondeoAdenda
					project={props.project}
					amendment={props.amendment}
					address={p.address}
					canClaim={p.canClaim}
					muxedAddress={props.muxedAddress}
					muxId={p.muxId}
					remainingFunding={p.remainingFunding}
					unallocatedVault={p.unallocatedVault}
					fundingPct={p.fundingPct}
					pushAmountStr={p.pushAmountStr}
					claimAmountStr={p.claimAmountStr}
					isPushing={p.isPushing}
					isClaiming={p.isClaiming}
					copiedMux={p.copiedMux}
					lastPushTxHash={p.lastPushTxHash}
					deposits={p.deposits}
					totalDetectedAmount={p.totalDetectedAmount}
					isWatchingBell={p.isWatchingBell}
					funderActor={p.funderActor}
					bellOperatorActor={p.bellOperatorActor}
					onPushAmountChange={p.setPushAmountStr}
					onClaimAmountChange={p.setClaimAmountStr}
					onCopyMux={() => void p.handleCopyMux()}
					onPushDeposit={() => void p.handlePushDeposit()}
					onClaimPush={() => void p.handleClaimPush()}
					onSwitchActor={p.handleSwitchActor}
				/>
			</div>
		</div>
	)
}
