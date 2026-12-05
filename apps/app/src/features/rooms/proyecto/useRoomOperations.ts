import {
	Networks,
	TransactionBuilder,
	rpc,
} from "@stellar-scaffold/app-lib/sdk"
import { useQuery } from "@tanstack/react-query"
import { useMemo, useState } from "react"
import {
	buildBellPushTransferXdr,
	deriveMuxedContractAddress,
} from "../../../lib/adenda-bell"
import {
	type BellClaim,
	type TxSigner,
	approveNode,
	cancelProject,
	claimBellReceipt,
	completeRoomProject,
	createAmendment,
	disputeNode,
	finalizeDelivery,
	getAdendaConfig,
	getConfig,
	getLastTxHash,
	refundBellReceipt,
	releaseBatch,
	resolveDispute,
	signAmendment,
	submitDelivery,
} from "../../../lib/adenda-client"
import { parseUsdc } from "../../../lib/adenda-format"
import { sha256Hex } from "../../../lib/adenda-hash"
import { type BellState, type Room, roomApi } from "../room-api"
import { useRoomAction } from "../room-ui"
import { appendRoomTxLog } from "./txLogSala"

export interface PendingEvidenceLog {
	nodeId: string
	action: "deliver" | "dispute" | "resolve"
	note: string
	evidenceUri: string
	txHash: string
}

export function useRoomOperations({
	room,
	path,
	signer,
	refetch,
}: {
	room: Room
	path: string
	signer: TxSigner | null
	refetch: () => Promise<unknown>
}) {
	const hasChain = Boolean(
		room.status !== "draft" && room.chainProjectId && room.contractId,
	)
	const contractId = room.contractId ?? ""
	const projectId = room.chainProjectId ? BigInt(room.chainProjectId) : 0n
	const cfg = useMemo(
		() => ({ ...getAdendaConfig(), adendaContractId: contractId }),
		[contractId],
	)

	const bell = useQuery({
		queryKey: ["bell", room.projectId, room.role, signer?.publicKey],
		queryFn: () => roomApi<BellState>(`${path}/bell`),
		enabled: hasChain && room.role !== "provider",
		refetchInterval: 6000,
	})

	const contract = useQuery({
		queryKey: ["room-contract", contractId],
		queryFn: () => getConfig(cfg),
		enabled: hasChain && Boolean(bell.data?.canOperate),
	})

	const action = useRoomAction(async () => {
		await refetch()
		if (hasChain && room.role !== "provider") await bell.refetch()
	})

	const [notes, setNotes] = useState<
		Record<string, { note: string; evidenceUri: string }>
	>({})
	const [pendingLog, setPendingLog] = useState<PendingEvidenceLog>()

	const runSigned = (
		work: (wallet: TxSigner) => Promise<unknown>,
		successMessage?: string,
		txLabel?: string,
	) => {
		void action.run(async () => {
			if (!signer || cfg.networkPassphrase !== Networks.TESTNET) {
				throw new Error("Conecta una wallet vinculada y selecciona Testnet.")
			}
			const beforeHash = getLastTxHash()
			await work(signer)
			const afterHash = getLastTxHash()
			if (afterHash && afterHash !== beforeHash) {
				appendRoomTxLog(
					room.projectId,
					afterHash,
					txLabel ?? successMessage ?? "Transacción firmada",
				)
			}
		}, successMessage)
	}

	const storeLog = async (log: PendingEvidenceLog) => {
		const { nodeId, ...entry } = log
		await roomApi(`${path}/nodes/${nodeId}/disputes`, entry)
		setPendingLog(undefined)
	}

	const logAction = (
		nodeId: string,
		kind: "deliver" | "dispute" | "resolve",
		approve = false,
	) =>
		runSigned(async (wallet) => {
			const { note, evidenceUri } = notes[nodeId] || {
				note: "",
				evidenceUri: "",
			}
			if (!note.trim()) throw new Error("Escribe una nota antes de firmar.")
			const evidence = { note: note.trim(), evidenceUri: evidenceUri.trim() }
			const evidenceHash = await sha256Hex({
				pid: Number(projectId),
				nid: Number(nodeId),
				actor: wallet.publicKey,
				action: kind,
				...evidence,
			})
			const input = {
				projectId,
				nodeId: BigInt(nodeId),
				evidenceHash,
				signTransaction: wallet.signTransaction,
			}
			if (kind === "deliver") {
				await submitDelivery({ ...input, payee: wallet.publicKey }, cfg)
			}
			if (kind === "dispute") {
				await disputeNode({ ...input, funder: wallet.publicKey }, cfg)
			}
			if (kind === "resolve") {
				await resolveDispute(
					{ ...input, approve, arbiter: wallet.publicKey },
					cfg,
				)
			}
			const txHash = getLastTxHash()
			if (!txHash) {
				throw new Error("La transacción confirmada no devolvió su hash.")
			}
			const labelKind =
				kind === "deliver"
					? `Entrega #${nodeId}`
					: kind === "dispute"
						? `Disputa #${nodeId}`
						: `Resolución #${nodeId}`
			appendRoomTxLog(room.projectId, txHash, labelKind)
			const log = { nodeId, action: kind, ...evidence, txHash }
			setPendingLog(log)
			await storeLog(log)
		})

	const sendDeposit = async (
		wallet: TxSigner,
		targetId: string,
		amountText: string,
	) => {
		const xdr = await buildBellPushTransferXdr({
			...cfg,
			fromAddress: wallet.publicKey,
			muxedContractAddress: deriveMuxedContractAddress(
				contractId,
				projectId,
				BigInt(targetId),
			),
			amount: parseUsdc(amountText),
		})
		const { signedTxXdr } = await wallet.signTransaction(xdr, {
			address: wallet.publicKey,
			networkPassphrase: cfg.networkPassphrase,
		})
		const server = new rpc.Server(cfg.rpcUrl, { allowHttp: cfg.allowHttp })
		const result = await server.sendTransaction(
			TransactionBuilder.fromXDR(signedTxXdr, cfg.networkPassphrase),
		)
		if (result.status !== "PENDING" && result.status !== "DUPLICATE") {
			throw new Error(
				"Stellar no aceptó el depósito. Revisa el estado antes de volver a enviarlo.",
			)
		}
		if (result.hash) {
			appendRoomTxLog(
				room.projectId,
				result.hash,
				`Depósito Bell (${amountText})`,
			)
		}
	}

	const muxedAddressFor = (targetId: string): string | null => {
		if (!hasChain || !contractId) return null
		try {
			return deriveMuxedContractAddress(
				contractId,
				projectId,
				BigInt(targetId),
			)
		} catch {
			return null
		}
	}

	const isBusiness = room.role === "business"
	const isClient = room.role === "client"
	const isArbiter = room.role === "arbiter"
	const isProvider = room.role === "provider"
	const adminWallet = room.scope?.scope.admin ?? room.project?.admin
	const funderWallet = room.scope?.scope.funder ?? room.project?.funder
	const arbiterWallet = room.scope?.scope.arbiter ?? room.project?.arbiter

	const expectedClient = isClient && signer?.publicKey === funderWallet
	const expectedBusiness = isBusiness && signer?.publicKey === adminWallet
	const expectedArbiter =
		isArbiter &&
		(arbiterWallet ? signer?.publicKey === arbiterWallet : Boolean(signer))
	const approvedNodeIds = room.deliverables
		.filter((node) => node.status.toLowerCase() === "approved")
		.map((node) => BigInt(node.id))
	const unavailable = action.busy || !signer
	const active = room.status === "active"
	const operatorConnected = Boolean(
		signer && signer.publicKey === contract.data?.platform_admin,
	)

	const approveDeliverable = (nodeId: string) =>
		runSigned(
			(wallet) =>
				approveNode(
					{
						projectId,
						nodeId: BigInt(nodeId),
						approver: wallet.publicKey,
						signTransaction: wallet.signTransaction,
					},
					cfg,
				),
			"Entrega aprobada.",
		)

	const finalizeDeliverable = (nodeId: string) =>
		runSigned(
			(wallet) =>
				finalizeDelivery(
					{
						projectId,
						nodeId: BigInt(nodeId),
						sourceAddress: wallet.publicKey,
						signTransaction: wallet.signTransaction,
					},
					cfg,
				),
			"Revisión finalizada.",
		)

	const payApprovedBatch = () =>
		runSigned(
			(wallet) =>
				releaseBatch(
					{
						projectId,
						nodeIds: approvedNodeIds,
						sourceAddress: wallet.publicKey,
						signTransaction: wallet.signTransaction,
					},
					cfg,
				),
			"Pagos liberados a los proveedores.",
		)

	const proposeAmendment = (
		changes: Parameters<typeof createAmendment>[0]["changes"],
	) =>
		runSigned(
			(wallet) =>
				createAmendment(
					{
						projectId,
						changes,
						admin: wallet.publicKey,
						signTransaction: wallet.signTransaction,
					},
					cfg,
				),
			"Adenda propuesta en Stellar.",
		)

	const signPendingAmendment = (amendmentId: string) =>
		runSigned(
			(wallet) =>
				signAmendment(
					wallet,
					projectId,
					BigInt(amendmentId),
					wallet.publicKey,
					cfg,
				),
			"Adenda firmada.",
		)

	const claimDeposit = (
		eventId: string,
		allocations?: { nodeId: string; amountStroops: string }[],
	) =>
		runSigned(async (wallet) => {
			const claim = await roomApi<BellClaim>(`${path}/bell/claim`, {
				eventId,
				allocations,
			})
			await claimBellReceipt(wallet, contractId, claim)
		}, "Depósito acreditado.")

	const refundDeposit = (eventId: string) =>
		runSigned(async (wallet) => {
			const refund = await roomApi<Parameters<typeof refundBellReceipt>[2]>(
				`${path}/bell/refund`,
				{ eventId },
			)
			await refundBellReceipt(wallet, contractId, refund)
		}, "Devolución firmada.")

	const closeProjectBell = () =>
		runSigned(async (wallet) => {
			const intent = await roomApi<{ projectId: string }>(
				`${path}/bell/complete`,
				{},
			)
			await completeRoomProject(wallet, contractId, intent.projectId)
		}, "Cierre del proyecto firmado.")

	const cancelAsArbiter = () =>
		runSigned(
			(wallet) =>
				cancelProject(
					{
						projectId,
						byArbiter: true,
						sourceAddress: wallet.publicKey,
						signTransaction: wallet.signTransaction,
					},
					cfg,
				),
			"Proyecto cancelado.",
		)

	return {
		hasChain,
		contractId,
		projectId,
		bell,
		contract,
		action,
		notes,
		setNotes,
		pendingLog,
		storeLog,
		runSigned,
		logAction,
		sendDeposit,
		muxedAddressFor,
		isBusiness,
		isClient,
		isArbiter,
		isProvider,
		expectedClient,
		expectedBusiness,
		expectedArbiter,
		approvedNodeIds,
		unavailable,
		active,
		operatorConnected,
		approveDeliverable,
		finalizeDeliverable,
		payApprovedBatch,
		proposeAmendment,
		signPendingAmendment,
		claimDeposit,
		refundDeposit,
		closeProjectBell,
		cancelAsArbiter,
	}
}

export type RoomOperationsController = ReturnType<typeof useRoomOperations>
