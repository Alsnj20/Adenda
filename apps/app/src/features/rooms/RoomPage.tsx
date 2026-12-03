import {
	connectWallet,
	disconnectWallet,
	getWalletNetwork,
	paymentAssetSymbol,
	signMessage,
} from "@stellar-scaffold/app-lib"
import { Networks } from "@stellar-scaffold/app-lib/sdk"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { useParams } from "react-router-dom"
import { useWallet } from "../../hooks/useWallet"
import {
	addNode,
	createProject,
	getAdendaConfig,
	getProject,
} from "../../lib/adenda-client"
import { formatUsdc } from "../../lib/adenda-format"
import { RoomOperations } from "./RoomOperations"
import { ScopeEditor } from "./ScopeEditor"
import { type Role, type Room, roomApi } from "./room-api"
import {
	ActionMessage,
	buttonClass,
	cardClass,
	fieldClass,
	useRoomAction,
} from "./room-ui"

const roles: Record<Role, string> = {
	business: "Empresa",
	client: "Cliente",
	provider: "Proveedor",
	arbiter: "Árbitro",
	operator: "Operador de plataforma",
}
const statuses: Record<string, string> = {
	draft: "Borrador",
	active: "Activo",
	funded: "Fondeado",
	delivered: "Entregado",
	disputed: "En disputa",
	approved: "Aprobado",
	released: "Pagado",
	completed: "Cerrado",
	cancelled: "Cancelado",
}

export function RoomPage({ userId }: { userId: string }) {
	const { id } = useParams()
	const path = `/api/rooms/${encodeURIComponent(id ?? "")}`
	const query = useQuery({
		queryKey: ["room", userId, id],
		queryFn: () => roomApi<Room>(path),
		refetchInterval: 6000,
	})
	if (query.isError) return <p role="alert">{query.error.message}</p>
	if (!query.data) return <p role="status">Cargando proyecto…</p>
	return (
		<RoomContent
			key={id}
			room={query.data}
			path={path}
			refetch={query.refetch}
		/>
	)
}

function RoomContent({
	room,
	path,
	refetch,
}: {
	room: Room
	path: string
	refetch: () => Promise<unknown>
}) {
	const { address, networkPassphrase, signTransaction } = useWallet()
	const action = useRoomAction(refetch)
	const [email, setEmail] = useState("")
	const [inviteRole, setInviteRole] = useState<Role>("client")
	const [draftId, setDraftId] = useState(
		() => sessionStorage.getItem(`adenda:activation:${room.projectId}`) || "",
	)
	const linked = Boolean(address && room.wallets.includes(address))
	const wrongNetwork = Boolean(
		networkPassphrase && networkPassphrase !== Networks.TESTNET,
	)
	const signer =
		address && linked && !wrongNetwork
			? { publicKey: address, signTransaction }
			: null
	const scope = room.scope
	const activate = async () => {
		if (!signer || !scope?.accepted || signer.publicKey !== scope.scope.admin)
			throw new Error(
				"Vincula y conecta la wallet de empresa indicada en el alcance aprobado.",
			)
		const config = getAdendaConfig()
		if (
			config.networkPassphrase !== Networks.TESTNET ||
			!config.adendaContractId
		)
			throw new Error("Configura el contrato Adenda en Testnet.")
		const savedId = draftId.trim()
		const projectId = savedId
			? BigInt(savedId)
			: (
					await createProject({
						...scope.scope,
						metaHash: scope.hash,
						signTransaction,
					})
				).projectId
		sessionStorage.setItem(
			`adenda:activation:${room.projectId}`,
			String(projectId),
		)
		setDraftId(String(projectId))
		const project = await getProject(projectId)
		if (project.meta_hash !== scope.hash || project.admin !== scope.scope.admin)
			throw new Error("El proyecto Stellar no coincide con este alcance.")
		for (const node of scope.scope.deliverables.slice(
			Number(project.node_count),
		)) {
			await addNode({
				projectId,
				admin: scope.scope.admin,
				signTransaction,
				payee: node.payee,
				amount: BigInt(node.amount),
				deadline: BigInt(node.deadline),
				dependencies: node.dependencies.map(BigInt),
			})
		}
		await roomApi(`${path}/activate`, { chainProjectId: String(projectId) })
		sessionStorage.removeItem(`adenda:activation:${room.projectId}`)
	}
	const linkWallet = async () => {
		if (!address) throw new Error("Conecta la wallet que quieres vincular.")
		const network = await getWalletNetwork()
		if (network.supported && network.networkPassphrase !== Networks.TESTNET)
			throw new Error("Selecciona Testnet en la wallet.")
		const { challengeId, message } = await roomApi<{
			challengeId: string
			message: string
		}>("/api/wallets/challenge", { address })
		const result = await signMessage(message, {
			address,
			networkPassphrase: Networks.TESTNET,
		})
		if (result.signerAddress && result.signerAddress !== address)
			throw new Error("La wallet cambió de cuenta. Vuelve a intentarlo.")
		await roomApi("/api/wallets/verify", {
			challengeId,
			signature: result.signedMessage,
		})
	}
	return (
		<div className="grid gap-4">
			<header>
				<h1>{room.name}</h1>
				<p>
					{statuses[room.status]} · {roleLabels(room.role)}
				</p>
			</header>
			<ActionMessage error={action.error} notice={action.notice} />
			<section className={cardClass}>
				<h2>Wallet Stellar · Testnet</h2>
				{address ? (
					<p className="break-all">
						{address} {linked && "· Vinculada"}
					</p>
				) : (
					<p>
						Conecta Varial u otra wallet Stellar y selecciona Testnet. Solo se
						pedirá tu firma cuando realices una acción.
					</p>
				)}
				{wrongNetwork && (
					<p role="status">Selecciona Testnet antes de firmar.</p>
				)}
				<div className="flex flex-wrap gap-2">
					{!address ? (
						<button
							className={buttonClass}
							disabled={action.busy}
							onClick={() => void action.run(() => connectWallet())}
						>
							Conectar wallet Stellar
						</button>
					) : (
						<>
							{!linked && (
								<button
									className={buttonClass}
									disabled={action.busy || wrongNetwork}
									onClick={() =>
										void action.run(linkWallet, "Wallet vinculada.")
									}
								>
									Vincular wallet
								</button>
							)}
							<button
								type="button"
								disabled={action.busy}
								onClick={() => void action.run(() => disconnectWallet())}
							>
								Desconectar wallet
							</button>
						</>
					)}
				</div>
			</section>
			{room.role === "business" && room.status === "draft" && (
				<form
					className={cardClass}
					onSubmit={(event) => {
						event.preventDefault()
						void action.run(async () => {
							await roomApi(`${path}/invitations`, { email, role: inviteRole })
							setEmail("")
						}, "Invitación enviada.")
					}}
				>
					<h2>Invitar al proyecto</h2>
					<label>
						Correo de la persona invitada
						<input
							className={fieldClass}
							value={email}
							type="email"
							onChange={(event) => setEmail(event.target.value)}
							required
						/>
					</label>
					<label>
						Rol
						<select
							className={fieldClass}
							value={inviteRole}
							onChange={(event) => setInviteRole(event.target.value as Role)}
						>
							{(["client", "provider", "arbiter"] as const).map((role) => (
								<option key={role} value={role}>
									{roles[role]}
								</option>
							))}
						</select>
					</label>
					<button className={buttonClass} disabled={action.busy}>
						Enviar invitación
					</button>
				</form>
			)}
			{room.role === "business" && room.status === "draft" && (
				<ScopeEditor
					key={scope?.revision}
					room={room}
					path={path}
					busy={action.busy}
					run={action.run}
				/>
			)}
			{room.role === "business" && room.members.length > 0 && (
				<section className={cardClass}>
					<h2>Miembros del proyecto</h2>
					{room.members.map((member) => (
						<div
							key={member.userId}
							className="flex flex-wrap items-center gap-2"
						>
							<span>
								{member.email} · {roleLabels(member.role)}
							</span>
							{member.role !== "business" && (
								<button
									disabled={action.busy}
									onClick={() => {
										if (
											window.confirm(`¿Quitar el acceso a ${member.email}?`)
										) {
											void action.run(
												() =>
													roomApi(
														`${path}/members/${member.userId}`,
														undefined,
														"DELETE",
													),
												"Acceso revocado.",
											)
										}
									}}
								>
									Quitar acceso
								</button>
							)}
						</div>
					))}
				</section>
			)}
			{scope && (
				<section className={cardClass}>
					<h2>
						Alcance {scope.revision} ·{" "}
						{scope.accepted ? "Aprobado" : "Pendiente de aprobación"}
					</h2>
					<p>{scope.scope.description}</p>
					<p>
						Cliente: {scope.scope.funder} · Árbitro:{" "}
						{scope.scope.arbiter || "Sin árbitro"}
					</p>
					<p>
						{scope.scope.payoutMode === "ByDeliverable"
							? "Pago por entregable"
							: "Pago al completar todos los entregables"}
					</p>
					<ul>
						{scope.scope.deliverables.map((node, index) => (
							<li key={index}>
								<strong>{node.title}</strong> ·{" "}
								{formatUsdc(BigInt(node.amount))} {paymentAssetSymbol} ·{" "}
								{new Date(Number(node.deadline) * 1000).toLocaleString()}
								<p>{node.description}</p>
								<p>Responsable: {node.payee}</p>
								{node.dependencies.length > 0 && (
									<p>Depende de {node.dependencies.join(", ")}</p>
								)}
							</li>
						))}
					</ul>
					{room.role === "client" && !scope.accepted && (
						<button
							className={buttonClass}
							disabled={action.busy}
							onClick={() =>
								void action.run(
									() =>
										roomApi(`${path}/scope/accept`, {
											revision: scope.revision,
											hash: scope.hash,
										}),
									"Alcance aprobado.",
								)
							}
						>
							Aprobar alcance
						</button>
					)}
					{room.status === "draft" &&
						scope.accepted &&
						room.role === "business" && (
							<>
								<label>
									ID en Stellar si ya empezaste la activación
									<input
										className={fieldClass}
										inputMode="numeric"
										value={draftId}
										onChange={(event) => setDraftId(event.target.value)}
									/>
								</label>
								<button
									className={buttonClass}
									disabled={action.busy || !signer}
									onClick={() =>
										void action.run(activate, "Proyecto activado.")
									}
								>
									Activar en Stellar
								</button>
							</>
						)}
				</section>
			)}
			<section className={cardClass}>
				<h2>Entregables</h2>
				{room.deliverables.length === 0 && (
					<p>Todavía no hay entregables activos.</p>
				)}
				{room.deliverables.map((node) => (
					<article
						key={node.id}
						className="rounded-control border border-borde p-3"
					>
						<h3>{node.title}</h3>
						<p>
							{statuses[node.status?.toLowerCase()] ||
								node.status ||
								"Pendiente"}
						</p>
						{node.description && <p>{node.description}</p>}
						{node.amount !== undefined && (
							<p>{formatUsdc(BigInt(node.amount))} {paymentAssetSymbol}</p>
						)}
						{node.deadline !== undefined && (
							<p>
								Fecha límite:{" "}
								{new Date(Number(node.deadline) * 1000).toLocaleString()}
							</p>
						)}
						{node.disputes?.map((entry, index) => (
							<p key={index}>
								{entry.note}
								{entry.evidenceUri &&
									/^https:\/\//i.test(entry.evidenceUri) && (
										<>
											{" "}
											·{" "}
											<a
												href={entry.evidenceUri}
												target="_blank"
												rel="noreferrer"
											>
												Ver evidencia
											</a>
										</>
									)}
							</p>
						))}
					</article>
				))}
			</section>
			{room.status !== "draft" &&
				room.chainProjectId &&
				room.contractId &&
				(room.status === "active" || room.role !== "provider") && (
					<RoomOperations
						room={room}
						path={path}
						signer={signer}
						refetch={refetch}
					/>
				)}
			{room.status === "completed" &&
				(room.role === "business" || room.role === "client") && (
					<a href={`${path}/report.pdf`}>Descargar informe de cierre (PDF)</a>
				)}
		</div>
	)
}

function roleLabels(role: Role) {
	return roles[role] || role
}
