import { paymentAssetSymbol } from "@stellar-scaffold/app-lib"
import {
	Networks,
	rpc,
	TransactionBuilder,
} from "@stellar-scaffold/app-lib/sdk"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import {
	buildBellPushTransferXdr,
	deriveMuxedContractAddress,
} from "../../lib/adenda-bell"
import {
	approveNode,
	type BellClaim,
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
	type TxSigner,
} from "../../lib/adenda-client"
import { formatUsdc, parseUsdc } from "../../lib/adenda-format"
import { sha256Hex } from "../../lib/adenda-hash"
import { type BellState, type Deposit, type Room, roomApi } from "./room-api"
import {
	ActionMessage,
	buttonClass,
	cardClass,
	fieldClass,
	useRoomAction,
} from "./room-ui"

export function RoomOperations({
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
	const contractId = room.contractId
	const chainProjectId = room.chainProjectId
	if (contractId == null || chainProjectId == null) {
		throw new Error("RoomOperations requires a room with a deployed contract")
	}
	const projectId = BigInt(chainProjectId)
	const cfg = { ...getAdendaConfig(), adendaContractId: contractId }
	const bell = useQuery({
		queryKey: ["bell", room.projectId, room.role, signer?.publicKey],
		queryFn: () => roomApi<BellState>(`${path}/bell`),
		enabled: room.role !== "provider",
		refetchInterval: 6000,
	})
	const contract = useQuery({
		queryKey: ["room-contract", contractId],
		queryFn: () => getConfig(cfg),
		enabled: Boolean(bell.data?.canOperate),
	})
	const action = useRoomAction(async () => {
		await refetch()
		if (room.role !== "provider") await bell.refetch()
	})
	const [funding, setFunding] = useState("")
	const [target, setTarget] = useState("0")
	const [amendmentNode, setAmendmentNode] = useState("")
	const [amendmentAmount, setAmendmentAmount] = useState("")
	const [notes, setNotes] = useState<
		Record<string, { note: string; evidenceUri: string }>
	>({})
	const [pendingLog, setPendingLog] = useState<{
		nodeId: string
		action: "deliver" | "dispute" | "resolve"
		note: string
		evidenceUri: string
		txHash: string
	}>()
	const runSigned = (work: (signer: TxSigner) => Promise<unknown>) => {
		void action.run(async () => {
			if (!signer || cfg.networkPassphrase !== Networks.TESTNET)
				throw new Error("Conecta una wallet vinculada y selecciona Testnet.")
			await work(signer)
		})
	}
	const storeLog = async (log: NonNullable<typeof pendingLog>) => {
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
			if (kind === "deliver")
				await submitDelivery({ ...input, payee: wallet.publicKey }, cfg)
			if (kind === "dispute")
				await disputeNode({ ...input, funder: wallet.publicKey }, cfg)
			if (kind === "resolve")
				await resolveDispute(
					{ ...input, approve, arbiter: wallet.publicKey },
					cfg,
				)
			const txHash = getLastTxHash()
			if (!txHash)
				throw new Error("La transacción confirmada no devolvió su hash.")
			const log = { nodeId, action: kind, ...evidence, txHash }
			setPendingLog(log)
			await storeLog(log)
		})
	const sendDeposit = async (wallet: TxSigner) => {
		const xdr = await buildBellPushTransferXdr({
			...cfg,
			fromAddress: wallet.publicKey,
			muxedContractAddress: deriveMuxedContractAddress(
				contractId,
				projectId,
				BigInt(target),
			),
			amount: parseUsdc(funding),
		})
		const { signedTxXdr } = await wallet.signTransaction(xdr, {
			address: wallet.publicKey,
			networkPassphrase: cfg.networkPassphrase,
		})
		const server = new rpc.Server(cfg.rpcUrl, { allowHttp: cfg.allowHttp })
		const result = await server.sendTransaction(
			TransactionBuilder.fromXDR(signedTxXdr, cfg.networkPassphrase),
		)
		if (result.status !== "PENDING" && result.status !== "DUPLICATE")
			throw new Error(
				"Stellar no aceptó el depósito. Revisa el estado antes de volver a enviarlo.",
			)
		setFunding("")
	}
	const pending = room.pendingAmendment
	const isBusiness = room.role === "business"
	const isClient = room.role === "client"
	const isArbiter = room.role === "arbiter"
	const expectedClient =
		isClient && signer?.publicKey === room.scope?.scope.funder
	const expectedBusiness =
		isBusiness && signer?.publicKey === room.scope?.scope.admin
	const expectedArbiter =
		isArbiter &&
		(room.scope
			? signer?.publicKey === room.scope.scope.arbiter
			: Boolean(signer))
	const approvedNodeIds = room.deliverables
		.filter((node) => node.status.toLowerCase() === "approved")
		.map((node) => BigInt(node.id))
	const unavailable = action.busy || !signer
	const active = room.status === "active"
	const operatorConnected = Boolean(
		signer && signer.publicKey === contract.data?.platform_admin,
	)
	return (
		<section className={cardClass}>
			<h2>Acciones del proyecto</h2>
			<ActionMessage error={action.error} notice={action.notice} />
			{pendingLog && (
				<button
					type="button"
					className={buttonClass}
					disabled={action.busy}
					onClick={() =>
						void action.run(() => storeLog(pendingLog), "Evidencia registrada.")
					}
				>
					Reintentar registro de evidencia
				</button>
			)}
			{active &&
				room.deliverables.map((node) => {
					const status = node.status.toLowerCase()
					const ownDelivery =
						(isBusiness || room.role === "provider") &&
						node.payee === signer?.publicKey &&
						["funded", "disputed"].includes(status)
					const review = isClient && status === "delivered"
					const resolve = isArbiter && status === "disputed"
					const finalize =
						isBusiness &&
						status === "delivered" &&
						node.reviewDeadline &&
						Number(node.reviewDeadline) * 1000 <= Date.now()
					if (!(ownDelivery || review || resolve || finalize)) return null
					const note = notes[node.id] || { note: "", evidenceUri: "" }
					const edit = (key: "note" | "evidenceUri", value: string) =>
						setNotes({ ...notes, [node.id]: { ...note, [key]: value } })
					return (
						<fieldset
							className="grid gap-2 rounded-control border border-borde p-3"
							key={node.id}
						>
							<legend>{node.title}</legend>
							{(ownDelivery || review || resolve) && (
								<>
									<label>
										Nota del entregable
										<input
											className={fieldClass}
											value={note.note}
											onChange={(event) => edit("note", event.target.value)}
										/>
									</label>
									{!resolve && (
										<label>
											Enlace a evidencia
											<input
												className={fieldClass}
												type="url"
												value={note.evidenceUri}
												onChange={(event) =>
													edit("evidenceUri", event.target.value)
												}
											/>
										</label>
									)}
								</>
							)}
							<div className="flex flex-wrap gap-2">
								{ownDelivery && (
									<button
										type="button"
										className={buttonClass}
										disabled={unavailable}
										onClick={() => logAction(node.id, "deliver")}
									>
										Enviar entrega
									</button>
								)}
								{review && (
									<>
										<button
											type="button"
											className={buttonClass}
											disabled={unavailable || !expectedClient}
											onClick={() =>
												runSigned((wallet) =>
													approveNode(
														{
															projectId,
															nodeId: BigInt(node.id),
															approver: wallet.publicKey,
															signTransaction: wallet.signTransaction,
														},
														cfg,
													),
												)
											}
										>
											Aprobar entrega
										</button>
										<button
											type="button"
											className={buttonClass}
											disabled={unavailable || !expectedClient}
											onClick={() => logAction(node.id, "dispute")}
										>
											Abrir disputa
										</button>
									</>
								)}
								{resolve && (
									<>
										<button
											type="button"
											className={buttonClass}
											disabled={unavailable || !expectedArbiter}
											onClick={() => logAction(node.id, "resolve", true)}
										>
											Resolver y aprobar
										</button>
										<button
											type="button"
											className={buttonClass}
											disabled={unavailable || !expectedArbiter}
											onClick={() => logAction(node.id, "resolve")}
										>
											Resolver y devolver
										</button>
									</>
								)}
								{finalize && (
									<button
										type="button"
										className={buttonClass}
										disabled={unavailable || !expectedBusiness}
										onClick={() =>
											runSigned((wallet) =>
												finalizeDelivery(
													{
														projectId,
														nodeId: BigInt(node.id),
														sourceAddress: wallet.publicKey,
														signTransaction: wallet.signTransaction,
													},
													cfg,
												),
											)
										}
									>
										Finalizar revisión
									</button>
								)}
							</div>
						</fieldset>
					)
				})}
			{active && isBusiness && approvedNodeIds.length > 0 && (
				<button
					type="button"
					className={buttonClass}
					disabled={unavailable || !expectedBusiness}
					onClick={() =>
						runSigned((wallet) =>
							releaseBatch(
								{
									projectId,
									nodeIds: approvedNodeIds,
									sourceAddress: wallet.publicKey,
									signTransaction: wallet.signTransaction,
								},
								cfg,
							),
						)
					}
				>
					Pagar entregables aprobados
				</button>
			)}
			{active &&
				(pending ? (
					<div className="grid gap-2">
						<p>Adenda {pending.id} pendiente</p>
						{signer &&
							pending.requiredSigners?.includes(signer.publicKey) &&
							!pending.signatures?.includes(signer.publicKey) && (
								<button
									type="button"
									className={buttonClass}
									disabled={unavailable}
									onClick={() =>
										runSigned((wallet) =>
											signAmendment(
												wallet,
												projectId,
												BigInt(pending.id),
												wallet.publicKey,
												cfg,
											),
										)
									}
								>
									Firmar adenda
								</button>
							)}
					</div>
				) : (
					isBusiness && (
						<form
							className={cardClass}
							onSubmit={(event) => {
								event.preventDefault()
								runSigned((wallet) =>
									createAmendment(
										{
											projectId,
											changes: [
												{
													target: BigInt(amendmentNode),
													amount: parseUsdc(amendmentAmount),
												},
											],
											admin: wallet.publicKey,
											signTransaction: wallet.signTransaction,
										},
										cfg,
									),
								)
							}}
						>
							<h3>Proponer adenda de presupuesto</h3>
							<label>
								Entregable
								<select
									className={fieldClass}
									value={amendmentNode}
									onChange={(event) => setAmendmentNode(event.target.value)}
									required
								>
									<option value="">Selecciona un entregable</option>
									{room.deliverables
										.filter(
											(node) =>
												!["released", "cancelled"].includes(
													node.status.toLowerCase(),
												),
										)
										.map((node) => (
											<option key={node.id} value={node.id}>
												{node.title}
											</option>
										))}
								</select>
							</label>
							<label>
								Nuevo monto ({paymentAssetSymbol})
								<input
									className={fieldClass}
									type="number"
									min="0.0000001"
									step="0.0000001"
									value={amendmentAmount}
									onChange={(event) => setAmendmentAmount(event.target.value)}
									required
								/>
							</label>
							<button
								type="submit"
								className={buttonClass}
								disabled={unavailable || !expectedBusiness}
							>
								Crear adenda
							</button>
						</form>
					)
				))}
			{active && isClient && (
				<form
					className={cardClass}
					onSubmit={(event) => {
						event.preventDefault()
						runSigned(sendDeposit)
					}}
				>
					<h3>Depositar en Bell</h3>
					<label>
						Destino
						<select
							className={fieldClass}
							value={target}
							onChange={(event) => setTarget(event.target.value)}
						>
							<option value="0">Fondeo inicial</option>
							{pending && (
								<option value={pending.id}>Adenda {pending.id}</option>
							)}
						</select>
					</label>
					<label>
						Monto del depósito ({paymentAssetSymbol})
						<input
							className={fieldClass}
							type="number"
							min="0.0000001"
							step="0.0000001"
							required
							value={funding}
							onChange={(event) => setFunding(event.target.value)}
						/>
					</label>
					<button
						type="submit"
						className={buttonClass}
						disabled={unavailable || !expectedClient}
					>
						Firmar depósito
					</button>
				</form>
			)}
			{bell.data && (
				<div className="grid gap-2">
					<h3>Depósitos Bell</h3>
					{!bell.data.inSync && (
						<p role="status">Esperando sincronización de Stellar.</p>
					)}
					{bell.data.canOperate && !operatorConnected && (
						<p>Conecta la wallet de operador de la plataforma para firmar.</p>
					)}
					{bell.data.deposits.map((deposit) => (
						<BellDeposit
							key={deposit.eventId}
							deposit={deposit}
							room={room}
							contractId={contractId}
							path={path}
							canClaim={bell.data.canOperate && bell.data.inSync}
							disabled={unavailable || !operatorConnected}
							runSigned={runSigned}
						/>
					))}
					{bell.data.canOperate && bell.data.canClose && (
						<button
							type="button"
							className={buttonClass}
							disabled={unavailable || !operatorConnected}
							onClick={() =>
								runSigned(async (wallet) => {
									const intent = await roomApi<{ projectId: string }>(
										`${path}/bell/complete`,
										{},
									)
									await completeRoomProject(
										wallet,
										contractId,
										intent.projectId,
									)
								})
							}
						>
							Firmar cierre del proyecto
						</button>
					)}
				</div>
			)}
			{active && expectedArbiter && (
				<button
					type="button"
					className={buttonClass}
					disabled={unavailable}
					onClick={() => {
						if (
							window.confirm(
								"¿Cancelar el proyecto y liquidar el saldo según el contrato?",
							)
						) {
							runSigned((wallet) =>
								cancelProject(
									{
										projectId,
										byArbiter: true,
										sourceAddress: wallet.publicKey,
										signTransaction: wallet.signTransaction,
									},
									cfg,
								),
							)
						}
					}}
				>
					Cancelar proyecto como árbitro
				</button>
			)}
		</section>
	)
}

function BellDeposit({
	deposit,
	room,
	contractId,
	path,
	canClaim,
	disabled,
	runSigned,
}: {
	deposit: Deposit
	room: Room
	contractId: string
	path: string
	canClaim: boolean
	disabled: boolean
	runSigned: (work: (signer: TxSigner) => Promise<unknown>) => void
}) {
	const [splits, setSplits] = useState<Record<string, string>>({})
	const genesis = deposit.amendmentId === "0"
	const actionable =
		canClaim &&
		room.status === "active" &&
		["detected", "pending", "ready"].includes(deposit.status.toLowerCase())
	const refundable =
		canClaim && ["detected", "review"].includes(deposit.status.toLowerCase())
	return (
		<form
			className="grid gap-2 rounded-control border border-borde p-3"
			onSubmit={(event) => {
				event.preventDefault()
				runSigned(async (wallet) => {
					const allocations = Object.entries(splits)
						.filter(([, amount]) => amount !== "" && Number(amount) > 0)
						.map(([nodeId, amount]) => ({
							nodeId,
							amountStroops: parseUsdc(amount).toString(),
						}))
					const claim = await roomApi<BellClaim>(`${path}/bell/claim`, {
						eventId: deposit.eventId,
						allocations: genesis ? allocations : undefined,
					})
					await claimBellReceipt(wallet, contractId, claim)
				})
			}}
		>
			<p>
				{formatUsdc(BigInt(deposit.amountStroops))} {paymentAssetSymbol} ·{" "}
				{deposit.status}
			</p>
			{actionable && (
				<>
					{genesis &&
						room.deliverables
							.filter((node) =>
								["draft", "funded"].includes(node.status.toLowerCase()),
							)
							.map((node) => (
								<label key={node.id}>
									Asignar a {node.title} ({paymentAssetSymbol})
									<input
										className={fieldClass}
										type="number"
										min="0"
										step="0.0000001"
										value={splits[node.id] || ""}
										onChange={(event) =>
											setSplits({ ...splits, [node.id]: event.target.value })
										}
									/>
								</label>
							))}
					<button type="submit" className={buttonClass} disabled={disabled}>
						Firmar acreditación
					</button>
				</>
			)}
			{refundable && (
				<button
					type="button"
					className={buttonClass}
					disabled={disabled}
					onClick={() => {
						if (
							!window.confirm(
								"¿Devolver este depósito a la wallet que lo envió?",
							)
						)
							return
						runSigned(async (wallet) => {
							const refund = await roomApi<
								Parameters<typeof refundBellReceipt>[2]
							>(`${path}/bell/refund`, { eventId: deposit.eventId })
							await refundBellReceipt(wallet, contractId, refund)
						})
					}}
				>
					Firmar devolución
				</button>
			)}
		</form>
	)
}
