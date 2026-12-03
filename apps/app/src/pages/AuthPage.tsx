import { connectWallet, stellarNetwork } from "@stellar-scaffold/app-lib"
import { type FormEvent, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import {
	ROLES_PERSPECTIVA,
	type RolPerspectiva,
} from "../features/perspectiva/modelo"
import { usePerspectiva } from "../features/perspectiva/usePerspectiva"
import { useNotification } from "../hooks/useNotification"
import { useWallet } from "../hooks/useWallet"
import { shortAddr } from "../lib/adenda-format"
import { botonPrimario, campo } from "../styles/controles"

type PestanaAuth = "conectar" | "crear"
type RolAuth = "Admin" | "Funder" | "Proveedor" | "Externo"

const ROLES_AUTH: { etiqueta: RolAuth; perspectiva: RolPerspectiva }[] = [
	{ etiqueta: "Admin", perspectiva: "empresa" },
	{ etiqueta: "Funder", perspectiva: "cliente" },
	{ etiqueta: "Proveedor", perspectiva: "subcontratista" },
	{ etiqueta: "Externo", perspectiva: "empresa" },
]

export default function AuthPage() {
	const navegar = useNavigate()
	const { address, actors, activeActor, selectActor, isPending } = useWallet()
	const { cambiarRol, perfil, guardarPerfil } = usePerspectiva()
	const { addNotification } = useNotification()

	const [pestana, setPestana] = useState<PestanaAuth>("conectar")
	const [rolAuth, setRolAuth] = useState<RolAuth>("Admin")
	const [nombre, setNombre] = useState(perfil.nombre)
	const [rolRegistro, setRolRegistro] = useState<RolAuth>("Proveedor")
	const [conectando, setConectando] = useState(false)

	const perspectivaActiva =
		ROLES_AUTH.find((r) => r.etiqueta === rolAuth)?.perspectiva ?? "empresa"

	async function manejarConectarWallet() {
		setConectando(true)
		try {
			await connectWallet()
			addNotification("Wallet conectada correctamente.", "success")
		} catch (err) {
			addNotification(
				err instanceof Error ? err.message : "No se pudo conectar la wallet.",
				"error",
			)
		} finally {
			setConectando(false)
		}
	}

	function continuar() {
		cambiarRol(perspectivaActiva)
		void navegar(ROLES_PERSPECTIVA[perspectivaActiva].rutaInicio)
	}

	function crearCuentaLocal(evento: FormEvent<HTMLFormElement>) {
		evento.preventDefault()
		const limpio = nombre.trim()
		if (!limpio) {
			addNotification("Ingresa tu nombre para continuar.", "warning")
			return
		}
		const persp =
			ROLES_AUTH.find((r) => r.etiqueta === rolRegistro)?.perspectiva ??
			"subcontratista"
		guardarPerfil({
			nombre: limpio,
			correo: perfil.correo,
			rolPredeterminado: persp,
		})
		cambiarRol(persp)
		addNotification(
			"Cuenta guardada localmente (endpoint de perfil/auth pendiente en apps/ENDPOINTS_PENDIENTES.md).",
			"success",
		)
		void navegar(ROLES_PERSPECTIVA[persp].rutaInicio)
	}

	return (
		<div className="grid min-h-dvh grid-cols-1 bg-fondo font-app text-texto lg:grid-cols-[520px_minmax(0,1fr)] [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-foco">
			<section className="flex flex-col justify-between gap-8 bg-navegacion p-6 text-texto-inverso md:p-12">
				<Link
					to="/"
					className="inline-flex w-fit items-center gap-2 font-marca text-xl font-medium text-texto-inverso no-underline"
				>
					<span
						className="grid size-8 place-items-center rounded-control bg-accion text-accion-texto"
						aria-hidden="true"
					>
						A
					</span>
					Adenda
				</Link>

				<div className="grid gap-5">
					<span className="font-etiqueta text-xs font-bold tracking-wider text-accion uppercase">
						Acceso seguro
					</span>
					<h1 className="m-0 font-marca text-[clamp(2rem,4vw,2.75rem)] leading-tight font-normal">
						Tu plata, respaldada por firmas.
					</h1>
					<ul className="m-0 grid list-none gap-3 p-0 text-sm text-texto-inverso-suave">
						<li>✓ Sin Excel: todo queda en una transacción</li>
						<li>✓ Atómico: o firman todos o no se mueve nada</li>
						<li>✓ En 5 segundos: del clic al fondeo</li>
					</ul>
					<span className="font-etiqueta text-xs font-bold text-accion">
						1 TX · 4 FIRMAS
					</span>
				</div>

				<div className="border-0 border-t border-solid border-panel pt-4 font-etiqueta text-xs text-texto-inverso-suave">
					RED: {stellarNetwork}
				</div>
			</section>

			<main className="flex items-center justify-center bg-fondo p-4 md:p-10">
				<div className="grid w-full max-w-md gap-4 rounded-panel border border-borde bg-superficie-menta p-6">
					<div className="grid gap-1">
						<span className="font-etiqueta text-xs font-semibold tracking-wider text-texto-secundario uppercase">
							Conecta y firma
						</span>
						<h2 className="m-0 font-marca text-2xl font-medium">
							Entra a tu obra
						</h2>
					</div>

					<div
						className="grid grid-cols-2 gap-1 rounded-control border border-solid border-borde bg-fondo p-1"
						role="tablist"
						aria-label="Modo de acceso"
					>
						<button
							type="button"
							role="tab"
							aria-selected={pestana === "conectar"}
							onClick={() => setPestana("conectar")}
							className={`min-h-10 cursor-pointer rounded-control border text-sm font-semibold ${
								pestana === "conectar"
									? "border-navegacion bg-navegacion text-texto-inverso"
									: "border-transparent bg-transparent text-texto-secundario"
							}`}
						>
							Conectar wallet
						</button>
						<button
							type="button"
							role="tab"
							aria-selected={pestana === "crear"}
							onClick={() => setPestana("crear")}
							className={`min-h-10 cursor-pointer rounded-control border text-sm font-semibold ${
								pestana === "crear"
									? "border-navegacion bg-navegacion text-texto-inverso"
									: "border-transparent bg-transparent text-texto-secundario"
							}`}
						>
							Crear cuenta
						</button>
					</div>

					{pestana === "conectar" ? (
						<div className="grid gap-3">
							{actors.length > 0 ? (
								<div className="grid gap-1.5">
									{actors.slice(0, 6).map((actor) => {
										const seleccionado = activeActor?.id === actor.id
										return (
											<button
												key={actor.id}
												type="button"
												onClick={() => selectActor(actor.id)}
												className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-control border px-3 py-2 text-left text-sm ${
													seleccionado
														? "border-navegacion bg-fondo font-semibold"
														: "border-borde bg-superficie hover:bg-fondo"
												}`}
											>
												<span>{actor.label}</span>
												<span className="font-etiqueta text-xs text-texto-secundario">
													{shortAddr(actor.publicKey)} →
												</span>
											</button>
										)
									})}
								</div>
							) : (
								<div className="grid gap-2">
									{["Freighter", "WalletsKit"].map((proveedor) => (
										<button
											key={proveedor}
											type="button"
											disabled={conectando || isPending}
											onClick={() => void manejarConectarWallet()}
											className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-control border border-borde bg-fondo px-3.5 py-2 text-sm font-semibold text-texto hover:bg-superficie"
										>
											<span>{proveedor}</span>
											<span aria-hidden="true">→</span>
										</button>
									))}
								</div>
							)}

							<div className="grid gap-2 pt-1">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<span className="font-etiqueta text-xs text-texto">
										{address ? shortAddr(address) : "Sin wallet conectada"}
									</span>
									<span className="rounded-control bg-exito-fondo px-2 py-0.5 font-etiqueta text-[10px] font-bold text-exito-texto">
										{stellarNetwork}
									</span>
								</div>

								<div
									className="flex flex-wrap gap-1.5"
									role="group"
									aria-label="Rol de entrada"
								>
									{ROLES_AUTH.map(({ etiqueta }) => {
										const activo = rolAuth === etiqueta
										return (
											<button
												key={etiqueta}
												type="button"
												aria-pressed={activo}
												onClick={() => setRolAuth(etiqueta)}
												className={`min-h-8 cursor-pointer rounded-control border px-2.5 py-1 text-xs font-semibold ${
													activo
														? "border-transparent bg-accion text-accion-texto"
														: "border-borde bg-fondo text-texto-secundario hover:text-texto"
												}`}
											>
												{etiqueta}
											</button>
										)
									})}
								</div>
							</div>

							<button
								type="button"
								className={`${botonPrimario} w-full cursor-pointer`}
								onClick={continuar}
							>
								Continuar →
							</button>

							<Link
								to="/overview"
								className="text-center text-xs font-semibold text-texto-secundario no-underline hover:text-texto hover:underline"
							>
								Lectura pública sin wallet
							</Link>

							{conectando && (
								<p
									role="status"
									className="m-0 rounded-control bg-fondo px-3 py-2 font-etiqueta text-xs text-texto-secundario"
								>
									Conectando…
								</p>
							)}
						</div>
					) : null}

					<form
						onSubmit={crearCuentaLocal}
						className="grid gap-2.5 border-0 border-t border-solid border-borde pt-3"
					>
						<span className="text-xs font-semibold text-texto-secundario">
							¿Primera vez?
						</span>
						<input
							className={campo}
							type="text"
							placeholder="Tu nombre"
							value={nombre}
							onChange={(e) => setNombre(e.target.value)}
						/>
						<select
							className={campo}
							aria-label="Rol inicial"
							value={rolRegistro}
							onChange={(e) => setRolRegistro(e.target.value as RolAuth)}
						>
							{ROLES_AUTH.map(({ etiqueta }) => (
								<option key={etiqueta} value={etiqueta}>
									{etiqueta}
								</option>
							))}
						</select>
						<button
							type="submit"
							className="min-h-11 w-full cursor-pointer rounded-control border-0 bg-navegacion px-4 py-2 text-sm font-semibold text-texto-inverso hover:bg-panel"
						>
							Crear cuenta
						</button>
					</form>
				</div>
			</main>
		</div>
	)
}
