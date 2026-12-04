import { rpc, TransactionBuilder } from "@stellar-scaffold/app-lib/sdk"
import { buildBellPushTransferXdr } from "../../lib/adenda-bell"
import {
	approveNode,
	cancelProject,
	claimNodeDeposit,
	disputeNode,
	finalizeDelivery,
	getAdendaConfig,
	getLastTxHash,
	type NodeView,
	type Project,
	releaseBatch,
	resolveDispute,
	submitDelivery,
	type TxSigner,
} from "../../lib/adenda-client"
import { parseAdendaError } from "../../lib/adenda-errors"
import { formatUsdc, shortAddr } from "../../lib/adenda-format"
import { sha256Hex } from "../../lib/adenda-hash"
import { addRoomDisputeLog } from "../../lib/rooms-client"
import { findActorByPublicKey } from "../../lib/testnet-signer"

export interface ContextoTxTablero {
	pid: bigint
	address: string
	signTransaction: TxSigner["signTransaction"]
	addNotification: (
		message: string,
		type: "primary" | "secondary" | "success" | "error" | "warning",
		extra?: { txHash?: string },
	) => void
}

export async function ejecutarPushGenesisBell(
	ctx: ContextoTxTablero,
	muxedAddress: string,
	amount: bigint,
): Promise<void> {
	const cfg = getAdendaConfig()
	const xdrStr = await buildBellPushTransferXdr({
		rpcUrl: cfg.rpcUrl,
		networkPassphrase: cfg.networkPassphrase,
		usdcContractId: cfg.usdcContractId,
		fromAddress: ctx.address,
		muxedContractAddress: muxedAddress,
		amount,
		allowHttp: cfg.allowHttp,
	})
	const { signedTxXdr } = await ctx.signTransaction(xdrStr, {
		networkPassphrase: cfg.networkPassphrase,
		address: ctx.address,
	})
	const server = new rpc.Server(cfg.rpcUrl, {
		allowHttp: Boolean(cfg.allowHttp),
	})
	const sendResp = await server.sendTransaction(
		TransactionBuilder.fromXDR(signedTxXdr, cfg.networkPassphrase),
	)
	if (sendResp.status === "ERROR") {
		throw new Error(parseAdendaError(sendResp.errorResult ?? sendResp).message)
	}
	const deadline = Date.now() + 30_000
	while (Date.now() < deadline) {
		const txResp = await server.getTransaction(sendResp.hash)
		if (txResp.status === rpc.Api.GetTransactionStatus.SUCCESS) {
			ctx.addNotification(
				`Depósito push de ${formatUsdc(amount, { compact: true })} enviado a la Bóveda Bell W…`,
				"success",
				{ txHash: sendResp.hash },
			)
			return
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

export async function ejecutarClaimNodo(
	ctx: ContextoTxTablero,
	node: NodeView,
	claimAmount: bigint,
): Promise<void> {
	const signer: TxSigner = {
		publicKey: ctx.address,
		signTransaction: (xdrStr, opts) => ctx.signTransaction(xdrStr, opts),
	}
	const { txHash } = await claimNodeDeposit(
		signer,
		ctx.pid,
		node.id,
		claimAmount,
	)
	ctx.addNotification(
		`Depósito de ${formatUsdc(claimAmount, { compact: true })} confirmado para el entregable #${node.id.toString()}.`,
		"success",
		{ txHash },
	)
}

export async function ejecutarAprobarNodo(
	ctx: ContextoTxTablero,
	node: NodeView,
): Promise<void> {
	const { txHash } = await approveNode({
		projectId: ctx.pid,
		nodeId: node.id,
		approver: ctx.address,
		signTransaction: ctx.signTransaction,
	})
	ctx.addNotification(
		`Visto bueno registrado para el entregable #${node.id.toString()}.`,
		"success",
		{ txHash },
	)
}

export async function ejecutarCobroLote(
	ctx: ContextoTxTablero,
	nodeIds: bigint[],
): Promise<void> {
	const { txHash } = await releaseBatch({
		projectId: ctx.pid,
		nodeIds,
		sourceAddress: ctx.address,
		signTransaction: ctx.signTransaction,
	})
	ctx.addNotification(
		`Cobro completado para ${nodeIds.length} entregable(s) hacia sus proveedores.`,
		"success",
		{ txHash },
	)
}

export async function ejecutarEntregaNodo(
	ctx: ContextoTxTablero,
	node: NodeView,
	isRedelivery: boolean,
): Promise<void> {
	const actorLabel =
		findActorByPublicKey(ctx.address)?.label || shortAddr(ctx.address)
	const note = isRedelivery
		? "Re-entrega corregida enviada on-chain (reinicia ventana de revisión de 7 días)."
		: "Entrega enviada on-chain (inicia ventana de revisión de 7 días)."
	const evidenceHash = await sha256Hex({
		pid: Number(ctx.pid),
		nid: Number(node.id),
		actor: actorLabel,
		action: "deliver",
		note,
		evidenceUri: "",
	})
	await submitDelivery({
		projectId: ctx.pid,
		nodeId: node.id,
		payee: ctx.address,
		evidenceHash,
		signTransaction: ctx.signTransaction,
	})
	const txHash = getLastTxHash() ?? undefined
	await addRoomDisputeLog(Number(ctx.pid), Number(node.id), {
		actor: actorLabel,
		action: "deliver",
		note,
		txHash,
	})
	ctx.addNotification(
		isRedelivery
			? `Re-entrega del entregable #${node.id.toString()} registrada. Ventana de 7 días reiniciada.`
			: `Entregable #${node.id.toString()} marcado como entregado. Ventana de revisión de 7 días iniciada.`,
		"success",
		txHash ? { txHash } : undefined,
	)
}

export async function ejecutarFinalizarEntrega(
	ctx: ContextoTxTablero,
	node: NodeView,
): Promise<void> {
	await finalizeDelivery({
		projectId: ctx.pid,
		nodeId: node.id,
		sourceAddress: ctx.address,
		signTransaction: ctx.signTransaction,
	})
	const txHash = getLastTxHash() ?? undefined
	ctx.addNotification(
		`Auto-aprobación (7d) completada para el entregable #${node.id.toString()}.`,
		"success",
		txHash ? { txHash } : undefined,
	)
}

export async function ejecutarDisputaNodo(
	ctx: ContextoTxTablero,
	node: NodeView,
	reason: string,
): Promise<void> {
	const actorLabel =
		findActorByPublicKey(ctx.address)?.label || shortAddr(ctx.address)
	const evidenceHash = await sha256Hex({
		pid: Number(ctx.pid),
		nid: Number(node.id),
		actor: actorLabel,
		action: "dispute",
		note: reason,
		evidenceUri: "",
	})
	await disputeNode({
		projectId: ctx.pid,
		nodeId: node.id,
		funder: ctx.address,
		evidenceHash,
		signTransaction: ctx.signTransaction,
	})
	const txHash = getLastTxHash() ?? undefined
	await addRoomDisputeLog(Number(ctx.pid), Number(node.id), {
		actor: actorLabel,
		action: "dispute",
		note: reason,
		txHash,
	})
	ctx.addNotification(
		`Entrega #${node.id.toString()} objetada. El entregable quedó congelado en disputa.`,
		"warning",
		txHash ? { txHash } : undefined,
	)
}

export async function ejecutarResolverDisputa(
	ctx: ContextoTxTablero,
	node: NodeView,
	approve: boolean,
): Promise<void> {
	await resolveDispute({
		projectId: ctx.pid,
		nodeId: node.id,
		approve,
		arbiter: ctx.address,
		signTransaction: ctx.signTransaction,
	})
	const txHash = getLastTxHash() ?? undefined
	const actorLabel =
		findActorByPublicKey(ctx.address)?.label || shortAddr(ctx.address)
	await addRoomDisputeLog(Number(ctx.pid), Number(node.id), {
		actor: actorLabel,
		action: "resolve",
		note: approve
			? "Árbitro resolvió la disputa aprobando el entregable."
			: "Árbitro devolvió el entregable a estado Fondeado para corrección.",
		txHash,
	})
	ctx.addNotification(
		approve
			? `Disputa #${node.id.toString()} resuelta: entregable aprobado por el Árbitro.`
			: `Disputa #${node.id.toString()} resuelta: entregable devuelto a Fondeado.`,
		"success",
		txHash ? { txHash } : undefined,
	)
}

export async function ejecutarCancelarProyecto(
	ctx: ContextoTxTablero,
	project: Project,
	byArbiter: boolean,
): Promise<void> {
	const extraSignerSecrets: string[] = []
	if (!byArbiter) {
		const adminActor = findActorByPublicKey(project.admin)
		const funderAct = findActorByPublicKey(project.funder)
		if (ctx.address !== project.admin && adminActor) {
			extraSignerSecrets.push(adminActor.secret)
		}
		if (ctx.address !== project.funder && funderAct) {
			extraSignerSecrets.push(funderAct.secret)
		}
	}
	const { refunded, txHash } = await cancelProject({
		projectId: ctx.pid,
		byArbiter,
		sourceAddress: ctx.address,
		signTransaction: ctx.signTransaction,
		extraSignerSecrets,
	})
	ctx.addNotification(
		`Proyecto cancelado${byArbiter ? " por Árbitro" : " (2-de-2 PM + Cliente)"}. Reembolso al Funder: ${formatUsdc(refunded, { compact: true })}.`,
		"success",
		{ txHash },
	)
}
