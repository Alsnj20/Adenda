import { disconnectWallet } from "@stellar-scaffold/app-lib"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import {
	Link,
	Navigate,
	Route,
	Routes,
	useNavigate,
	useSearchParams,
} from "react-router-dom"
import LandingPage from "../../pages/LandingPage"
import { type Account, type RoomSummary, roomApi } from "./room-api"
import { RoomPage } from "./RoomPage"
import {
	ActionMessage,
	buttonClass,
	cardClass,
	fieldClass,
	useRoomAction,
} from "./room-ui"

type Session = { user: { id: string; email: string } } | null

export function RoomApp() {
	const session = useQuery({
		queryKey: ["session"],
		queryFn: () => roomApi<Session>("/api/auth/get-session"),
	})
	return (
		<Routes>
			<Route path="/" element={<LandingPage roomWorkflow />} />
			<Route path="/auth" element={<AuthScreen session={session.data} />} />
			<Route path="/invite" element={<AuthScreen session={session.data} />} />
			<Route path="/registro" element={<Navigate to="/auth" replace />} />
			<Route
				path="*"
				element={
					session.isPending ? (
						<p role="status">Cargando sesión…</p>
					) : session.isError ? (
						<p role="alert">{session.error.message}</p>
					) : session.data ? (
						<Workspace session={session.data} />
					) : (
						<Navigate to="/auth" replace />
					)
				}
			/>
		</Routes>
	)
}

function AuthScreen({ session }: { session?: Session }) {
	const [search] = useSearchParams()
	const token = search.get("token")
	const [typedEmail, setEmail] = useState("")
	const [otp, setOtp] = useState("")
	const [sent, setSent] = useState(false)
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	const action = useRoomAction()
	const invite = useQuery({
		queryKey: ["invite", token],
		queryFn: () =>
			roomApi<{ email: string }>(
				`/api/invitations/preview?token=${encodeURIComponent(token!)}`,
			),
		enabled: Boolean(token),
	})
	const email = invite.data?.email ?? typedEmail.trim()
	const join = async () => {
		const { projectId } = await roomApi<{ projectId: string }>(
			"/api/invitations/accept",
			{ token },
		)
		queryClient.removeQueries({ queryKey: ["invite", token] })
		navigate(`/rooms/${projectId}`, { replace: true })
	}
	const handleSubmit = (event: FormEvent) => {
		event.preventDefault()
		void action.run(async () => {
			if (!sent) {
				await roomApi("/api/auth/email-otp/send-verification-otp", {
					email,
					type: "sign-in",
				})
				setSent(true)
				return
			}
			await roomApi("/api/auth/sign-in/email-otp", { email, otp })
			await queryClient.invalidateQueries({ queryKey: ["session"] })
			if (token) await join()
			else navigate("/proyectos", { replace: true })
		})
	}
	return (
		<main className="mx-auto max-w-md p-6 text-texto">
			<Link to="/">Adenda</Link>
			<h1>{token ? "Invitación a un proyecto" : "Entrar a Adenda"}</h1>
			<ActionMessage
				error={invite.error?.message || action.error}
				notice={action.notice}
			/>
			{token && invite.isPending ? (
				<p role="status">Verificando invitación…</p>
			) : token && invite.isError ? null : session ? (
				<div className={cardClass}>
					<p>{session.user.email}</p>
					{!token ? (
						<Link to="/proyectos">Ir a mis proyectos</Link>
					) : session.user.email.toLowerCase() === email.toLowerCase() ? (
						<button
							className={buttonClass}
							disabled={action.busy}
							onClick={() => void action.run(join)}
						>
							Aceptar invitación
						</button>
					) : (
						<button
							className={buttonClass}
							disabled={action.busy}
							onClick={() =>
								void action.run(async () => {
									await roomApi("/api/auth/sign-out", {})
									await queryClient.invalidateQueries({ queryKey: ["session"] })
								})
							}
						>
							Cambiar de correo
						</button>
					)}
				</div>
			) : (
				<form className={cardClass} onSubmit={handleSubmit}>
					<label>
						Correo electrónico
						<input
							className={fieldClass}
							type="email"
							autoComplete="email"
							value={email}
							readOnly={Boolean(token) || sent}
							onChange={(event) => setEmail(event.target.value)}
							required
						/>
					</label>
					{sent && (
						<label>
							Código
							<input
								className={fieldClass}
								value={otp}
								onChange={(event) => setOtp(event.target.value)}
								autoComplete="one-time-code"
								inputMode="numeric"
								pattern="[0-9]{6}"
								required
							/>
						</label>
					)}
					<button className={buttonClass} disabled={action.busy}>
						{sent ? "Entrar" : "Enviar código"}
					</button>
					{sent && (
						<button
							type="button"
							disabled={action.busy}
							onClick={() =>
								void action.run(
									() =>
										roomApi("/api/auth/email-otp/send-verification-otp", {
											email,
											type: "sign-in",
										}),
									"Código enviado.",
								)
							}
						>
							Reenviar código
						</button>
					)}
				</form>
			)}
		</main>
	)
}

function Workspace({ session }: { session: NonNullable<Session> }) {
	const queryClient = useQueryClient()
	const action = useRoomAction()
	const navigate = useNavigate()
	return (
		<div className="min-h-screen bg-fondo text-texto">
			<header className="flex flex-wrap items-center justify-between gap-3 border-b border-borde bg-superficie px-6 py-3">
				<Link to="/proyectos" className="font-marca text-lg text-texto">
					Adenda · Mis proyectos
				</Link>
				<div className="flex flex-wrap items-center gap-3">
					<span>{session.user.email}</span>
					<button
						className={buttonClass}
						disabled={action.busy}
						onClick={() =>
							void action.run(async () => {
								await roomApi("/api/auth/sign-out", {})
								await disconnectWallet().catch(() => {})
								queryClient.clear()
								navigate("/auth", { replace: true })
							})
						}
					>
						Cerrar sesión
					</button>
				</div>
			</header>
			<main className="mx-auto max-w-5xl p-6">
				<ActionMessage error={action.error} />
				<Routes>
					<Route
						path="/proyectos"
						element={<RoomList userId={session.user.id} />}
					/>
					<Route
						path="/rooms/:id"
						element={<RoomPage userId={session.user.id} />}
					/>
					<Route path="*" element={<Navigate to="/proyectos" replace />} />
				</Routes>
			</main>
		</div>
	)
}

const statusLabels = {
	draft: "Borrador",
	active: "Activo",
	completed: "Cerrado",
	cancelled: "Cancelado",
}

function RoomList({ userId }: { userId: string }) {
	const [name, setName] = useState("")
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	const rooms = useQuery({
		queryKey: ["rooms", userId],
		queryFn: () => roomApi<{ projects: RoomSummary[] }>("/api/projects"),
	})
	const applications = useQuery({
		queryKey: ["business-applications", userId],
		queryFn: () =>
			roomApi<{ accounts: Account[] }>("/api/admin/business-accounts"),
	})
	const operatorRooms = useQuery({
		queryKey: ["operator-bell-rooms", userId],
		queryFn: () => roomApi<{ projects: RoomSummary[] }>("/api/admin/bell/rooms"),
		retry: false,
	})
	const action = useRoomAction()
	return (
		<div className="grid gap-4">
			<h1>Mis proyectos</h1>
			<ActionMessage
				error={action.error || rooms.error?.message}
				notice={action.notice}
			/>
			{rooms.isPending && <p role="status">Cargando proyectos…</p>}
			{rooms.data?.projects.length === 0 && <p>Todavía no tienes proyectos.</p>}
			<ul className="grid gap-3">
				{rooms.data?.projects.map((room) => (
					<li key={room.project_id} className={cardClass}>
						<Link to={`/rooms/${room.project_id}`}>{room.name}</Link>
						<p>{statusLabels[room.status]}</p>
					</li>
				))}
			</ul>
			{operatorRooms.data?.projects.length ? (
				<section className={cardClass}>
					<h2>Depósitos Bell por revisar</h2>
					<ul className="grid gap-2">
						{operatorRooms.data.projects.map((room) => (
							<li key={room.project_id}>
								<Link to={`/rooms/${room.project_id}`}>{room.name}</Link>
								<span> · Proyecto Stellar {room.chain_project_id}</span>
							</li>
						))}
					</ul>
				</section>
			) : null}
			<form
				className={cardClass}
				onSubmit={(event) => {
					event.preventDefault()
					void action.run(async () => {
						const { projectId } = await roomApi<{ projectId: string }>(
							"/api/rooms",
							{ name },
						)
						await queryClient.invalidateQueries({ queryKey: ["rooms", userId] })
						navigate(`/rooms/${projectId}`)
					})
				}}
			>
				<label>
					Nombre del proyecto
					<input
						className={fieldClass}
						value={name}
						onChange={(event) => setName(event.target.value)}
						required
					/>
				</label>
				<div className="flex flex-wrap gap-2">
					<button className={buttonClass} disabled={action.busy}>
						Crear proyecto
					</button>
					<button
						type="button"
						disabled={action.busy}
						onClick={() =>
							void action.run(async () => {
								const result = await roomApi<{ status: string }>(
									"/api/business-applications",
									{},
								)
								if (result.status !== "approved") setName("")
							}, "Solicitud registrada.")
						}
					>
						Solicitar cuenta de empresa
					</button>
				</div>
			</form>
			{applications.data && (
				<section className={cardClass}>
					<h2>Solicitudes de empresa</h2>
					{applications.data.accounts
						.filter((item) => item.status === "pending")
						.map((item) => (
							<div
								key={item.userId}
								className="flex items-center justify-between gap-2"
							>
								<span>{item.email}</span>
								{(["approved", "rejected"] as const).map((status) => (
									<button
										key={status}
										className={buttonClass}
										disabled={action.busy}
										onClick={() =>
											void action.run(async () => {
												await roomApi(
													`/api/admin/business-accounts/${item.userId}`,
													{ status },
													"PATCH",
												)
												await applications.refetch()
											})
										}
									>
										{status === "approved" ? "Aprobar" : "Rechazar"}
									</button>
								))}
							</div>
						))}
				</section>
			)}
		</div>
	)
}
