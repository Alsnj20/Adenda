import { useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useEffect, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import { useWallet } from "../../hooks/useWallet"
import { botonPrimario, botonSecundario } from "../../styles/controles"
import { actorKeyringParaRolJoin, type RolUnirse } from "./modeloRolSala"
import { PanelAcceso } from "./PanelAcceso"
import { type JoinAcceptResponse, type JoinPreview, roomApi } from "./room-api"
import { ActionMessage, useRoomAction } from "./room-ui"
import { estadosProyecto, rolesProyecto } from "./secciones/ProyectosSala"

type Session = { user: { id: string; email: string } } | null

const TARJETAS_ROL: {
	id: RolUnirse
	titulo: string
	subtitulo: string
	acento: string
	bordeActivo: string
}[] = [
	{
		id: "client",
		titulo: "Cliente",
		subtitulo: "Aprueba el alcance, fondea la bóveda y autoriza entregas.",
		acento: "bg-rosa/15",
		bordeActivo: "border-rosa",
	},
	{
		id: "provider",
		titulo: "Proveedor / Subcontratista",
		subtitulo: "Sube evidencia de tus entregables y cobra al aprobarse.",
		acento: "bg-aqua/15",
		bordeActivo: "border-aqua",
	},
	{
		id: "arbiter",
		titulo: "Árbitro",
		subtitulo: "Resuelve disputas de manera imparcial si surge un desacuerdo.",
		acento: "bg-uva/15",
		bordeActivo: "border-uva",
	},
]

function esRolUnirse(value: string | null): value is RolUnirse {
	return value === "client" || value === "provider" || value === "arbiter"
}

export function UnirseSala({ session }: { session?: Session }) {
	const { code } = useParams()
	const [search] = useSearchParams()
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	const action = useRoomAction()
	const { actors, selectActor } = useWallet()

	const [email, setEmail] = useState("")
	const [otp, setOtp] = useState("")
	const [sent, setSent] = useState(false)

	const preview = useQuery({
		queryKey: ["join-preview", code],
		queryFn: () =>
			roomApi<JoinPreview>(
				`/api/join/${encodeURIComponent(code ?? "")}/preview`,
			),
		enabled: Boolean(code),
		retry: false,
	})

	const roleParam = search.get("role")
	const [selectedRole, setSelectedRole] = useState<RolUnirse>(() =>
		esRolUnirse(roleParam) ? roleParam : "client",
	)

	const taken = preview.data?.takenRoles
	const isRoleDisabled = (role: RolUnirse) => {
		if (!taken) return false
		if (role === "client") return taken.client
		if (role === "arbiter") return taken.arbiter
		return false
	}

	useEffect(() => {
		if (!preview.data) return
		const desired = esRolUnirse(roleParam) ? roleParam : selectedRole
		const desiredTaken =
			(desired === "client" && preview.data.takenRoles.client) ||
			(desired === "arbiter" && preview.data.takenRoles.arbiter)
		if (!desiredTaken) {
			if (desired !== selectedRole) setSelectedRole(desired)
			return
		}
		const fallback =
			TARJETAS_ROL.find(
				(item) =>
					!(
						(item.id === "client" && preview.data.takenRoles.client) ||
						(item.id === "arbiter" && preview.data.takenRoles.arbiter)
					),
			)?.id ?? "provider"
		setSelectedRole(fallback)
	}, [preview.data, roleParam, selectedRole])

	const entornoLocal =
		import.meta.env.DEV &&
		["localhost", "127.0.0.1"].includes(window.location.hostname)

	const handleAuthSubmit = (event: FormEvent) => {
		event.preventDefault()
		const limpio = email.trim()
		void action.run(async () => {
			if (!sent) {
				await roomApi("/api/auth/email-otp/send-verification-otp", {
					email: limpio,
					type: "sign-in",
				})
				setSent(true)
				return
			}
			await roomApi("/api/auth/sign-in/email-otp", { email: limpio, otp })
			await queryClient.invalidateQueries({ queryKey: ["session"] })
		})
	}

	const handleJoin = () => {
		if (!code || !preview.data) return
		void action.run(async () => {
			const result = await roomApi<JoinAcceptResponse>(
				`/api/join/${encodeURIComponent(code)}/accept`,
				{ role: selectedRole },
			)
			const providerCount = preview.data.members.filter(
				(m) => m.role === "provider",
			).length
			const targetActorId = actorKeyringParaRolJoin(selectedRole, providerCount)
			if (actors.some((a) => a.id === targetActorId)) {
				selectActor(targetActorId)
			} else if (
				selectedRole === "provider" &&
				actors.some((a) => a.id === "datos")
			) {
				selectActor("datos")
			}
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["rooms"] }),
				queryClient.invalidateQueries({ queryKey: ["room"] }),
			])
			await navigate(`/rooms/${result.projectId}`, { replace: true })
		})
	}

	const conteoParticipantes = preview.data
		? preview.data.members.reduce<Record<string, number>>((acc, member) => {
				acc[member.role] = (acc[member.role] ?? 0) + 1
				return acc
			}, {})
		: {}

	return (
		<main className="min-h-dvh bg-fondo-niebla text-texto md:grid md:grid-cols-[minmax(360px,45%)_minmax(0,1fr)]">
			<PanelAcceso invitacion pasoCodigo={Boolean(session) || sent} />
			<section
				className="flex items-center justify-center px-5 py-10 sm:px-10 md:px-12 lg:px-16"
				aria-labelledby="titulo-unirse"
			>
				<div className="adenda-entrar-1 grid w-full max-w-[520px] gap-6 bg-superficie-menta p-7 sm:p-10">
					<header className="grid gap-1.5">
						<span className="font-etiqueta text-[11px] tracking-[0.14em] text-texto-secundario uppercase">
							Enlace de sala
						</span>
						<h1
							id="titulo-unirse"
							className="m-0 font-marca text-[1.75rem] leading-tight font-normal text-texto sm:text-[2rem]"
						>
							{preview.data ? preview.data.name : "Unirse a un proyecto"}
						</h1>
						{preview.data ? (
							<div className="flex flex-wrap items-center gap-2 pt-1">
								<span className="rounded-control bg-navegacion px-2.5 py-0.5 font-etiqueta text-[11px] text-accion">
									{estadosProyecto[preview.data.status] ?? preview.data.status}
								</span>
								{Object.entries(conteoParticipantes).map(([role, count]) => (
									<span
										key={role}
										className="rounded-control bg-fondo-niebla px-2.5 py-0.5 text-xs text-texto-secundario"
									>
										{rolesProyecto[role as keyof typeof rolesProyecto] ?? role}
										{count > 1 ? ` ×${count}` : ""}
									</span>
								))}
							</div>
						) : (
							<p className="m-0 text-sm text-texto-secundario">
								{preview.isPending
									? "Cargando detalles de la sala…"
									: "Verifica tu correo y elige tu rol para entrar."}
							</p>
						)}
					</header>

					<ActionMessage
						error={preview.error?.message || action.error}
						notice={action.notice}
					/>

					{preview.isError ? (
						<div className="grid gap-3 bg-fondo-niebla p-5 text-sm">
							<p className="m-0 text-texto-secundario">
								Este enlace no es válido o el proyecto ya no está disponible.
							</p>
							<Link to="/" className={`${botonSecundario} w-fit`}>
								Volver al inicio
							</Link>
						</div>
					) : preview.isPending ? (
						<p role="status" className="m-0 text-sm text-texto-secundario">
							Verificando enlace…
						</p>
					) : !session ? (
						<div className="grid gap-4">
							<div className="grid grid-cols-2 bg-fondo-niebla text-center text-xs">
								<span
									className={`py-2.5 font-normal transition-colors duration-200 ${
										!sent
											? "bg-navegacion text-texto-inverso"
											: "text-texto-secundario"
									}`}
								>
									1. Tu correo
								</span>
								<span
									className={`py-2.5 font-normal transition-colors duration-200 ${
										sent
											? "bg-navegacion text-texto-inverso"
											: "text-texto-secundario"
									}`}
								>
									2. Código OTP
								</span>
							</div>

							<form className="grid min-w-0 gap-4" onSubmit={handleAuthSubmit}>
								<label className="grid gap-1.5 text-xs font-normal text-texto-secundario">
									<span>Correo electrónico</span>
									<input
										className="min-h-12 w-full rounded-control border-0 bg-fondo-niebla px-4 text-sm text-texto placeholder:text-texto-secundario/70"
										type="email"
										autoComplete="email"
										placeholder="tu@correo.com"
										value={email}
										readOnly={sent}
										onChange={(event) => setEmail(event.target.value)}
										required
									/>
								</label>

								{sent && (
									<label className="adenda-entrar grid gap-1.5 text-xs font-normal text-texto-secundario">
										<span>Código de 6 dígitos</span>
										<input
											className="min-h-12 w-full rounded-control border-0 bg-fondo-niebla px-4 font-etiqueta text-base tracking-[0.25em] text-texto placeholder:tracking-normal placeholder:text-texto-secundario/70"
											placeholder="123456"
											value={otp}
											onChange={(event) => setOtp(event.target.value)}
											autoComplete="one-time-code"
											inputMode="numeric"
											pattern="[0-9]{6}"
											required
										/>
									</label>
								)}

								<button
									type="submit"
									className={`${botonPrimario} min-h-12 w-full`}
									disabled={action.busy}
								>
									{sent ? "Verificar y elegir rol" : "Enviar código"}
								</button>

								{sent && (
									<button
										type="button"
										disabled={action.busy}
										className="min-h-10 w-full cursor-pointer rounded-control border-0 bg-navegacion text-xs font-normal text-texto-inverso hover:bg-panel"
										onClick={() =>
											void action.run(
												() =>
													roomApi("/api/auth/email-otp/send-verification-otp", {
														email: email.trim(),
														type: "sign-in",
													}),
												"Código reenviado.",
											)
										}
									>
										Reenviar código
									</button>
								)}
							</form>
						</div>
					) : (
						<div className="adenda-entrar grid gap-4">
							<div className="flex flex-wrap items-center justify-between gap-2 bg-fondo-niebla px-4 py-3 text-xs">
								<span className="truncate font-etiqueta text-texto">
									Sesión: {session.user.email}
								</span>
								<button
									type="button"
									disabled={action.busy}
									onClick={() =>
										void action.run(async () => {
											await roomApi("/api/auth/sign-out", {})
											await queryClient.invalidateQueries({
												queryKey: ["session"],
											})
										})
									}
									className="cursor-pointer border-0 bg-transparent p-0 font-etiqueta text-[11px] text-texto-secundario underline underline-offset-4 hover:text-texto"
								>
									Cambiar cuenta
								</button>
							</div>

							<div
								className="grid gap-2.5"
								role="radiogroup"
								aria-label="Elige tu rol"
							>
								<span className="font-etiqueta text-[11px] tracking-wider text-texto-secundario uppercase">
									Elige tu rol en la sala
								</span>
								{TARJETAS_ROL.map((tarjeta, idx) => {
									const disabled = isRoleDisabled(tarjeta.id)
									const activo = selectedRole === tarjeta.id && !disabled
									return (
										<label
											key={tarjeta.id}
											style={{ animationDelay: `${idx * 70}ms` }}
											className={`adenda-entrar grid cursor-pointer gap-1 rounded-control border-2 border-solid p-4 text-start transition-all ${
												disabled
													? "cursor-not-allowed border-transparent bg-fondo-niebla/60 opacity-55"
													: activo
														? `${tarjeta.bordeActivo} ${tarjeta.acento} text-texto`
														: "border-transparent bg-fondo-niebla text-texto hover:bg-superficie"
											}`}
										>
											<input
												type="radio"
												name="rol-sala"
												className="sr-only"
												checked={activo}
												disabled={disabled || action.busy}
												onChange={() => setSelectedRole(tarjeta.id)}
											/>
											<div className="flex items-center justify-between gap-2">
												<span className="font-marca text-base font-medium text-texto">
													{tarjeta.titulo}
												</span>
												{disabled ? (
													<span className="rounded-control bg-borde/70 px-2 py-0.5 font-etiqueta text-[10px] text-texto-secundario uppercase">
														Ocupado
													</span>
												) : activo ? (
													<span className="rounded-control bg-navegacion px-2 py-0.5 font-etiqueta text-[10px] text-accion uppercase">
														Seleccionado
													</span>
												) : null}
											</div>
											<span className="text-xs leading-relaxed text-texto-secundario">
												{tarjeta.subtitulo}
											</span>
										</label>
									)
								})}
							</div>

							<button
								type="button"
								className={`${botonPrimario} min-h-12 w-full`}
								disabled={action.busy || isRoleDisabled(selectedRole)}
								onClick={handleJoin}
							>
								Entrar a la sala →
							</button>
						</div>
					)}

					<div className="flex flex-wrap items-center justify-between gap-2 pt-2">
						<span className="rounded-control bg-verde-ir px-2 py-0.5 font-etiqueta text-[10px] tracking-wider text-texto-inverso uppercase">
							Testnet
						</span>
						{entornoLocal ? (
							<a
								className="font-etiqueta text-[11px] text-texto-secundario underline underline-offset-4 hover:text-texto"
								href="http://localhost:8035"
								target="_blank"
								rel="noreferrer"
							>
								Abrir Mailpit local →
							</a>
						) : (
							<span className="font-etiqueta text-[11px] text-texto-secundario">
								Acceso rápido a sala
							</span>
						)}
					</div>
				</div>
			</section>
		</main>
	)
}
