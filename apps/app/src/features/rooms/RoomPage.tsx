import { Networks } from "@stellar-scaffold/app-lib/sdk"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { useParams } from "react-router-dom"
import { useWallet } from "../../hooks/useWallet"
import {
	addNode,
	createProject,
	getAdendaConfig,
	getLastTxHash,
	getProject,
} from "../../lib/adenda-client"
import { shortAddr } from "../../lib/adenda-format"
import { botonPrimario, panel } from "../../styles/controles"
import {
	CompartirEnlaceSala,
	ConfiguracionProyecto,
	InvitarProyecto,
	MiembrosProyecto,
	WalletProyecto,
} from "./ConfiguracionProyecto"
import { AdendasSala } from "./proyecto/AdendasSala"
import { AlcanceProyectoSala } from "./proyecto/AlcanceProyectoSala"
import {
	CabeceraProyectoSala,
	type PestanaSala,
} from "./proyecto/CabeceraProyectoSala"
import { DineroBellSala } from "./proyecto/DineroBellSala"
import { ROLES_SALA } from "./proyecto/modeloProyectoSala"
import { ResumenActoresYLogSala } from "./proyecto/ResumenActoresYLogSala"
import { TableroHitosSala } from "./proyecto/TableroHitosSala"
import { appendRoomTxLog } from "./proyecto/txLogSala"
import { useRoomOperations } from "./proyecto/useRoomOperations"
import { type Room, roomApi } from "./room-api"
import { ActionMessage, useRoomAction } from "./room-ui"
import { ScopeEditor } from "./ScopeEditor"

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
	const {
		address,
		activeActor,
		networkPassphrase,
		signTransaction,
		signMessage,
	} = useWallet()
	const action = useRoomAction(refetch)
	const [pestana, setPestana] = useState<PestanaSala>("hitos")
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
	const walletDeActivacionLista = Boolean(
		signer && signer.publicKey === scope?.scope.admin,
	)

	const ops = useRoomOperations({ room, path, signer, refetch })

	const activate = async () => {
		if (!signer || !scope?.accepted || signer.publicKey !== scope.scope.admin) {
			throw new Error(
				"Vincula y conecta la wallet de empresa indicada en el alcance aprobado.",
			)
		}
		const config = getAdendaConfig()
		if (
			config.networkPassphrase !== Networks.TESTNET ||
			!config.adendaContractId
		) {
			throw new Error("Configura el contrato Adenda en Testnet.")
		}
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
		if (!savedId) {
			appendRoomTxLog(
				room.projectId,
				getLastTxHash(),
				`Crear proyecto #${projectId}`,
			)
		}
		sessionStorage.setItem(
			`adenda:activation:${room.projectId}`,
			String(projectId),
		)
		setDraftId(String(projectId))
		const project = await getProject(projectId)
		if (project.meta_hash !== scope.hash || project.admin !== scope.scope.admin) {
			throw new Error("El proyecto Stellar no coincide con este alcance.")
		}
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
			appendRoomTxLog(
				room.projectId,
				getLastTxHash(),
				`Registrar entregable · ${node.title}`,
			)
		}
		await roomApi(`${path}/activate`, { chainProjectId: String(projectId) })
		sessionStorage.removeItem(`adenda:activation:${room.projectId}`)
	}

	const linkWallet = async () => {
		if (!address) throw new Error("Conecta la wallet que quieres vincular.")
		const { challengeId, message } = await roomApi<{
			challengeId: string
			message: string
		}>("/api/wallets/challenge", { address })
		const result = await signMessage(message)
		if (result.signerAddress && result.signerAddress !== address) {
			throw new Error("La wallet cambió de cuenta. Vuelve a intentarlo.")
		}
		await roomApi("/api/wallets/verify", {
			challengeId,
			signature: result.signedMessage,
		})
	}

	const wallet = (
		<WalletProyecto
			address={address}
			linked={linked}
			wrongNetwork={wrongNetwork}
			action={action}
			linkWallet={linkWallet}
		/>
	)

	const miembros = room.members.length > 0 && (
		<MiembrosProyecto
			room={room}
			path={path}
			action={action}
			roles={ROLES_SALA}
		/>
	)

	const bannerVincularWallet = address && !linked && !wrongNetwork && (
		<div
			role="region"
			aria-label="Vincular wallet a la sala"
			className="adenda-entrar flex flex-wrap items-center justify-between gap-3 rounded-panel border border-solid border-accion/40 bg-navegacion px-5 py-4 text-texto-inverso"
		>
			<div className="grid gap-0.5">
				<span className="font-etiqueta text-[10px] tracking-[0.14em] text-accion uppercase">
					Paso rápido · 1 clic
				</span>
				<p className="m-0 text-sm text-texto-inverso">
					Tu wallet{" "}
					<strong>
						{activeActor ? `${activeActor.label} · ` : ""}
						{shortAddr(address)}
					</strong>{" "}
					aún no está vinculada a tu cuenta en esta sala.
				</p>
			</div>
			<button
				type="button"
				className={botonPrimario}
				disabled={action.busy}
				onClick={() => void action.run(linkWallet, "Wallet vinculada.")}
			>
				Vincular wallet
			</button>
		</div>
	)

	const aviso = (
		<>
			{bannerVincularWallet}
			<ActionMessage error={action.error} notice={action.notice} />
		</>
	)

	const resumenAlcance = (
		<AlcanceProyectoSala
			room={room}
			path={path}
			action={action}
			draftId={draftId}
			setDraftId={setDraftId}
			walletDeActivacionLista={walletDeActivacionLista}
			activate={activate}
		/>
	)

	if (room.role === "business" && room.status === "draft") {
		return (
			<ConfiguracionProyecto
				nombre={room.name}
				aviso={aviso}
				hayCliente={room.members.some((miembro) => miembro.role === "client")}
				walletLista={Boolean(signer)}
				walletDeActivacionLista={walletDeActivacionLista}
				estadoAlcance={
					scope ? (scope.accepted ? "Aprobado" : "En revisión") : "Sin enviar"
				}
				participantes={
					<>
						<CompartirEnlaceSala
							joinCode={room.joinCode}
							path={path}
							action={action}
							roles={ROLES_SALA}
						/>
						<InvitarProyecto path={path} action={action} roles={ROLES_SALA} />
						{miembros}
					</>
				}
				wallet={wallet}
				alcance={
					<ScopeEditor
						key={scope?.revision}
						room={room}
						path={path}
						busy={action.busy}
						run={action.run}
					/>
				}
				revision={resumenAlcance}
			/>
		)
	}

	const esBorrador = room.status === "draft"
	const pestanaEfectiva: PestanaSala =
		room.role === "provider" && pestana === "dinero" ? "hitos" : pestana

	return (
		<div className="grid gap-5">
			<CabeceraProyectoSala
				room={room}
				path={path}
				pestana={pestanaEfectiva}
				alCambiarPestana={setPestana}
				mostrarPestanas={!esBorrador}
			/>

			{aviso}

			<ResumenActoresYLogSala room={room} activeAddress={address} />

			{(esBorrador || !linked || wrongNetwork) && wallet}

			{esBorrador ? (
				<div className="grid gap-5">
					{room.scope ? (
						resumenAlcance
					) : (
						<section className={`${panel} grid gap-2 md:p-6`}>
							<h2 className="m-0 font-marca text-xl font-medium text-texto">
								Proyecto en configuración
							</h2>
							<p className="m-0 text-sm text-texto-secundario">
								La empresa está preparando el alcance y los entregables. Cuando
								se active el contrato en Stellar podrás ver tus entregables y
								acciones aquí.
							</p>
						</section>
					)}
					{miembros}
				</div>
			) : (
				<>
					{pestanaEfectiva === "tablero" && (
						<TableroHitosSala
							room={room}
							ops={ops}
							signerAddress={signer?.publicKey}
							mostrarGrafo
						/>
					)}
					{pestanaEfectiva === "hitos" && (
						<TableroHitosSala
							room={room}
							ops={ops}
							signerAddress={signer?.publicKey}
							mostrarGrafo={false}
						/>
					)}
					{pestanaEfectiva === "dinero" && room.role !== "provider" && (
						<DineroBellSala room={room} path={path} ops={ops} />
					)}
					{pestanaEfectiva === "adendas" && (
						<AdendasSala
							room={room}
							ops={ops}
							signerAddress={signer?.publicKey}
							irADinero={
								room.role !== "provider"
									? () => setPestana("dinero")
									: undefined
							}
						/>
					)}
					{pestanaEfectiva === "alcance" && (
						<div className="grid gap-5">
							{linked && !wrongNetwork && wallet}
							{miembros}
							<AlcanceProyectoSala
								room={room}
								path={path}
								action={action}
								draftId={draftId}
								setDraftId={setDraftId}
								walletDeActivacionLista={walletDeActivacionLista}
								activate={activate}
								mostrarGrafo={false}
							/>
						</div>
					)}
				</>
			)}
		</div>
	)
}
