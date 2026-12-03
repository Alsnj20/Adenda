import { TransactionBuilder, rpc } from "@stellar-scaffold/app-lib/sdk"
import { type Amendment, type Project } from "../../lib/adenda-client"
import { parseAdendaError } from "../../lib/adenda-errors"
import { USDC_SCALE, formatUsdc } from "../../lib/adenda-format"
import { type TestnetActor } from "../../lib/testnet-signer"

export interface SiguientePasoAdenda {
	text: string
	actionLabel: string | null
	onAction?: () => void
	disabled: boolean
}

export function stroopsToInputAdenda(stroops: bigint): string {
	if (stroops <= 0n) return ""
	const whole = stroops / USDC_SCALE
	const rem = stroops % USDC_SCALE
	if (rem === 0n) return whole.toString()
	const frac = rem.toString().padStart(7, "0").replace(/0+$/, "")
	return `${whole.toString()}.${frac}`
}

export async function enviarXdrFirmado(
	signedTxXdr: string,
	rpcUrl: string,
	networkPassphrase: string,
	allowHttp?: boolean,
): Promise<string> {
	const server = new rpc.Server(rpcUrl, { allowHttp: Boolean(allowHttp) })
	const tx = TransactionBuilder.fromXDR(signedTxXdr, networkPassphrase)
	const sendResp = await server.sendTransaction(tx)
	if (sendResp.status === "ERROR") {
		throw new Error(parseAdendaError(sendResp.errorResult ?? sendResp).message)
	}
	const deadline = Date.now() + 30_000
	while (Date.now() < deadline) {
		const txResp = await server.getTransaction(sendResp.hash)
		if (txResp.status === rpc.Api.GetTransactionStatus.SUCCESS) {
			return sendResp.hash
		}
		if (txResp.status === rpc.Api.GetTransactionStatus.FAILED) {
			throw new Error(parseAdendaError(txResp.resultXdr ?? txResp).message)
		}
		await new Promise((r) => setTimeout(r, 1500))
	}
	throw new Error(
		`Transacción enviada (${sendResp.hash}) pero agotó el tiempo de confirmación.`,
	)
}

export function calcularSiguientePasoAdenda(params: {
	amendment: Amendment
	project: Project
	address: string | null | undefined
	sigCount: number
	reqSigCount: number
	canSign: boolean
	isSigning: boolean
	firstPendingSignerAddr: string | null
	firstPendingActor: TestnetActor | null
	remainingFunding: bigint
	unallocatedVault: bigint
	canClaim: boolean
	isClaiming: boolean
	bellOperatorActor: TestnetActor | null
	funderActor: TestnetActor | null
	describeSigner: (addr: string) => string
	onSign: () => void
	onClaim: () => void
	onSwitchActor: (id: string, label: string) => void
}): SiguientePasoAdenda | null {
	const {
		amendment,
		project,
		address,
		sigCount,
		reqSigCount,
		canSign,
		isSigning,
		firstPendingSignerAddr,
		firstPendingActor,
		remainingFunding,
		unallocatedVault,
		canClaim,
		isClaiming,
		bellOperatorActor,
		funderActor,
		describeSigner,
		onSign,
		onClaim,
		onSwitchActor,
	} = params

	if (amendment.executed) return null

	if (sigCount < reqSigCount) {
		if (canSign) {
			return {
				text: "Es tu turno: firma esta adenda para aprobar los cambios propuestos.",
				actionLabel: isSigning ? "Firmando…" : "Firmar adenda",
				onAction: onSign,
				disabled: isSigning,
			}
		}
		if (firstPendingSignerAddr) {
			const pendingName =
				firstPendingActor?.label ?? describeSigner(firstPendingSignerAddr)
			return {
				text: `Falta la firma de ${pendingName}.`,
				actionLabel: firstPendingActor
					? `Cambiar a ${firstPendingActor.label}`
					: null,
				onAction: firstPendingActor
					? () => onSwitchActor(firstPendingActor.id, firstPendingActor.label)
					: undefined,
				disabled: false,
			}
		}
	}

	if (remainingFunding > 0n) {
		if (unallocatedVault > 0n) {
			if (!canClaim) {
				return {
					text: "Ya llegó el depósito Bell. Cambia a PM / Operador Bell para confirmarlo y activar la nueva versión.",
					actionLabel: bellOperatorActor
						? "Cambiar a PM / Operador Bell"
						: null,
					onAction: bellOperatorActor
						? () => onSwitchActor(bellOperatorActor.id, bellOperatorActor.label)
						: undefined,
					disabled: false,
				}
			}
			return {
				text: `Ya llegó el depósito Bell (${formatUsdc(unallocatedVault, { compact: true })}). Confírmalo para activar la v${(project.version + 1n).toString()}.`,
				actionLabel: isClaiming ? "Confirmando…" : "Confirmar depósito Bell",
				onAction: onClaim,
				disabled: isClaiming,
			}
		}
		if (address !== project.funder) {
			const clientName = funderActor?.label ?? "Cliente"
			return {
				text: `Falta enviar ${formatUsdc(remainingFunding, { compact: true })} USDC a la dirección Bell W….`,
				actionLabel: funderActor ? `Cambiar a ${clientName}` : null,
				onAction: funderActor
					? () => onSwitchActor(funderActor.id, funderActor.label)
					: undefined,
				disabled: false,
			}
		}
		return {
			text: `Envía ${formatUsdc(remainingFunding, { compact: true })} USDC a la dirección Bell W… en el paso A para fondear esta adenda.`,
			actionLabel: null,
			onAction: undefined,
			disabled: false,
		}
	}

	return null
}
