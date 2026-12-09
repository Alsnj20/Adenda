import { useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { botonPrimario } from "../../styles/controles"
import { PanelAcceso } from "./PanelAcceso"
import { roomApi } from "./room-api"
import { ActionMessage, useRoomAction } from "./room-ui"

type Session = { user: { id: string; email: string } } | null

export function AccesoSala({ session }: { session?: Session }) {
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
		queryFn: () => {
			if (!token) throw new Error("Missing invite token")
			return roomApi<{ email: string }>(
				`/api/invitations/preview?token=${encodeURIComponent(token)}`,
			)
		},
		enabled: Boolean(token),
	})
	const email = invite.data?.email ?? typedEmail.trim()
	const entornoLocal =
		import.meta.env.DEV &&
		["localhost", "127.0.0.1"].includes(window.location.hostname)

	const join = async () => {
		const { projectId } = await roomApi<{ projectId: string }>(
			"/api/invitations/accept",
			{ token },
		)
		queryClient.removeQueries({ queryKey: ["invite", token] })
		await navigate(`/rooms/${projectId}`, { replace: true })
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
			else await navigate("/overview", { replace: true })
		})
	}

	return (
		<main className="min-h-dvh bg-fondo-niebla text-texto md:grid md:grid-cols-[minmax(360px,45%)_minmax(0,1fr)]">
			<PanelAcceso invitacion={Boolean(token)} pasoCodigo={sent} />
			<section
				className="flex items-center justify-center px-5 py-10 sm:px-10 md:px-12 lg:px-16"
				aria-labelledby="titulo-acceso"
			>
				<div className="adenda-entrar-1 grid w-full max-w-[460px] gap-6 bg-superficie-menta p-7 sm:p-10">
					<header className="grid gap-1.5">
						<span className="font-etiqueta text-[11px] tracking-[0.14em] text-texto-secundario uppercase">
							{token ? "Invitación directa" : "Acceso sin contraseña"}
						</span>
						<h1
							id="titulo-acceso"
							className="m-0 font-marca text-[1.75rem] leading-tight font-normal text-texto sm:text-[2rem]"
						>
							{token ? "Invitación a un proyecto" : "Entrar a Adenda"}
						</h1>
						<p className="m-0 text-sm text-texto-secundario">
							{token
								? "Confirma el correo de tu invitación para unirte a la sala."
								: "Usa tu correo para recibir un código de 6 dígitos."}
						</p>
					</header>

					<div
						className="grid grid-cols-2 bg-fondo-niebla text-center text-xs"
						aria-label="Pasos de acceso"
					>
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

					<ActionMessage
						error={invite.error?.message || action.error}
						notice={action.notice}
					/>

					{token && invite.isPending ? (
						<p role="status" className="m-0 text-sm text-texto-secundario">
							Verificando invitación…
						</p>
					) : token && invite.isError ? null : session ? (
						<div className="grid gap-4 bg-fondo-niebla p-5">
							<div className="grid gap-1">
								<span className="font-etiqueta text-[11px] tracking-wider text-texto-secundario uppercase">
									Sesión activa
								</span>
								<p className="m-0 font-etiqueta text-sm break-all text-texto">
									{session.user.email}
								</p>
							</div>
							{!token ? (
								<Link to="/overview" className={`${botonPrimario} w-full`}>
									Ir al resumen →
								</Link>
							) : session.user.email.toLowerCase() === email.toLowerCase() ? (
								<button
									type="button"
									className={`${botonPrimario} w-full`}
									disabled={action.busy}
									onClick={() => void action.run(join)}
								>
									Aceptar invitación
								</button>
							) : (
								<button
									type="button"
									className={`${botonPrimario} w-full`}
									disabled={action.busy}
									onClick={() =>
										void action.run(async () => {
											await roomApi("/api/auth/sign-out", {})
											await queryClient.invalidateQueries({
												queryKey: ["session"],
											})
										})
									}
								>
									Cambiar de correo
								</button>
							)}
						</div>
					) : (
						<form className="grid min-w-0 gap-4" onSubmit={handleSubmit}>
							<label className="grid gap-1.5 text-xs font-normal text-texto-secundario">
								<span>Correo electrónico</span>
								<input
									className="min-h-12 w-full rounded-control border-0 bg-fondo-niebla px-4 text-sm text-texto placeholder:text-texto-secundario/70"
									type="email"
									autoComplete="email"
									placeholder="tu@correo.com"
									aria-describedby="ayuda-codigo"
									value={email}
									readOnly={Boolean(token) || sent}
									onChange={(event) => setEmail(event.target.value)}
									required
								/>
							</label>

							{sent && (
								<label className="adenda-entrar grid gap-1.5 text-xs font-normal text-texto-secundario">
									<span>Código</span>
									<input
										className="min-h-12 w-full rounded-control border-0 bg-fondo-niebla px-4 font-etiqueta text-base tracking-[0.25em] text-texto placeholder:tracking-normal placeholder:text-texto-secundario/70"
										placeholder="123456"
										value={otp}
										onChange={(event) => setOtp(event.target.value)}
										autoComplete="one-time-code"
										aria-describedby="ayuda-codigo"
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
								{sent ? "Entrar" : "Enviar código"}
							</button>
							{!sent && import.meta.env.DEV && (
								<div className="grid gap-2">
									<span className="text-xs text-texto-secundario">
										Cuentas demo (seed local):
									</span>
									<div className="flex flex-wrap gap-2">
										{[
											{ correo: "negocio@adenda.local", rol: "empresa" },
											{ correo: "cliente@adenda.local", rol: "cliente" },
											{ correo: "proveedor@adenda.local", rol: "proveedor" },
											{ correo: "arbitro@adenda.local", rol: "árbitro" },
										].map(({ correo, rol }) => (
											<button
												key={correo}
												type="button"
												title={correo}
												disabled={action.busy}
												className="min-h-8 cursor-pointer rounded-control border-0 bg-navegacion px-2.5 py-1 font-etiqueta text-[10px] tracking-wider text-texto-inverso-suave uppercase hover:text-texto-inverso"
												onClick={() => setEmail(correo)}
											>
												{rol}
											</button>
										))}
									</div>
								</div>
							)}

							{sent && (
								<button
									type="button"
									disabled={action.busy}
									className="min-h-10 w-full cursor-pointer rounded-control border-0 bg-navegacion text-xs font-normal text-texto-inverso hover:bg-panel"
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

							<p
								id="ayuda-codigo"
								className="m-0 text-xs leading-relaxed text-texto-secundario"
								role={sent ? "status" : undefined}
							>
								{sent
									? `Enviamos un código de 6 dígitos a ${email}.`
									: "Si te invitaron a un proyecto, entra con el mismo correo de tu invitación."}
							</p>
						</form>
					)}

					<div className="flex flex-wrap items-center justify-between gap-2 pt-2">
						<span className="rounded-control bg-verde-ir px-2 py-0.5 font-etiqueta text-[10px] tracking-wider text-texto-inverso uppercase">
							Testnet
						</span>
						{entornoLocal ? (
							<a
								className="font-etiqueta text-[11px] text-texto-secundario underline underline-offset-4 hover:text-texto"
								href="http://localhost:8025"
								target="_blank"
								rel="noreferrer"
							>
								Abrir Mailpit local →
							</a>
						) : (
							<span className="font-etiqueta text-[11px] text-texto-secundario">
								Wallet solo al firmar
							</span>
						)}
					</div>
				</div>
			</section>
		</main>
	)
}
