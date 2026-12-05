import { useRef, useState, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { useWallet } from "../../hooks/useWallet"
import {
	botonPrimario,
	botonSecundario,
	campo,
	panel,
} from "../../styles/controles"
import {
	GuiaConfiguracionProyecto,
	pasosConfiguracion,
	indicacionesConfiguracion,
	type EstadoAlcance,
} from "./GuiaConfiguracionProyecto"
import { type Role, type Room, roomApi } from "./room-api"
import { type useRoomAction } from "./room-ui"
import { SelectorWalletInline } from "./SelectorWalletHibrida"

type AccionProyecto = ReturnType<typeof useRoomAction>

export function ConfiguracionProyecto({
	nombre,
	aviso,
	participantes,
	wallet,
	alcance,
	revision,
	hayCliente,
	walletLista,
	estadoAlcance,
	walletDeActivacionLista,
}: {
	nombre: string
	aviso: ReactNode
	participantes: ReactNode
	wallet: ReactNode
	alcance: ReactNode
	revision: ReactNode
	hayCliente: boolean
	walletLista: boolean
	estadoAlcance: EstadoAlcance
	walletDeActivacionLista: boolean
}) {
	const [pasoActual, setPasoActual] = useState(1)
	const paneles = useRef<Array<HTMLElement | null>>([])
	const contenidos = [participantes, wallet, alcance, revision]
	const totalPasos = pasosConfiguracion.length
	const pasoSiguiente = pasosConfiguracion[pasoActual]
	const pasosCompletados = [
		...(hayCliente ? [1] : []),
		...(walletLista ? [2] : []),
		...(estadoAlcance !== "Sin enviar" ? [3] : []),
		...(estadoAlcance === "Aprobado" && walletDeActivacionLista ? [4] : []),
	]

	function cambiarPaso(paso: number) {
		setPasoActual(paso)
		requestAnimationFrame(() => paneles.current[paso - 1]?.focus())
	}

	const indicaciones = indicacionesConfiguracion({
		hayCliente,
		walletLista,
		estadoAlcance,
		walletDeActivacionLista,
	})
	const indicacionActual =
		indicaciones[pasoActual as (typeof pasosConfiguracion)[number]["numero"]]

	return (
		<div className="grid gap-5 text-texto [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-foco">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex flex-wrap items-center gap-2 text-xs text-texto-secundario">
					<Link
						to="/proyectos"
						className="text-texto-secundario no-underline hover:text-texto hover:underline"
					>
						← Proyectos
					</Link>
					<span aria-hidden="true">/</span>
					<span className="text-texto">Nuevo proyecto · {nombre}</span>
					<span className="rounded-control bg-amarillo-espera/80 px-2 py-0.5 font-etiqueta text-[10px] tracking-wider text-texto uppercase">
						Borrador
					</span>
				</div>
			</div>

			<nav aria-label="Pasos de configuración">
				<ol className="m-0 grid list-none grid-cols-2 gap-2.5 p-0 sm:grid-cols-4">
					{pasosConfiguracion.map((paso) => {
						const activo = paso.numero === pasoActual
						const completo = pasosCompletados.includes(paso.numero)
						return (
							<li key={paso.numero} className="min-w-0">
								<button
									type="button"
									aria-current={activo ? "step" : undefined}
									onClick={() => cambiarPaso(paso.numero)}
									className={`flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-control border-0 px-4 py-2.5 text-sm font-normal transition-colors ${
										activo
											? paso.insignia
											: completo
												? "bg-verde-ir text-texto-inverso"
												: "bg-superficie text-texto-secundario hover:text-texto"
									}`}
								>
									<span aria-hidden="true" className="font-etiqueta text-xs">
										{completo && !activo ? "✓" : `0${paso.numero}`}
									</span>
									<span className="truncate">{paso.etiquetaCorta}</span>
								</button>
							</li>
						)
					})}
				</ol>
			</nav>

			<div className="grid items-start gap-5 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
				<aside className="grid min-w-0 gap-4 bg-superficie p-5 lg:sticky lg:top-6">
					<div className="grid gap-1">
						<span className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
							Nuevo proyecto
						</span>
						<h1 className="m-0 min-w-0 font-marca text-xl leading-snug font-normal wrap-anywhere text-texto">
							{nombre}
						</h1>
					</div>

					<ol className="m-0 grid list-none gap-2 p-0">
						{pasosConfiguracion.map((paso) => {
							const activo = paso.numero === pasoActual
							const completo = pasosCompletados.includes(paso.numero)
							return (
								<li key={paso.numero}>
									<button
										type="button"
										aria-current={activo ? "step" : undefined}
										onClick={() => cambiarPaso(paso.numero)}
										className={`flex w-full cursor-pointer items-start gap-3 rounded-control border-0 border-s-[3px] border-solid px-3.5 py-3 text-start transition-colors ${
											activo
												? `${paso.acento} ${paso.bordeActivo} text-texto`
												: "border-transparent bg-fondo-niebla text-texto hover:bg-fondo"
										}`}
									>
										<span
											aria-hidden="true"
											className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center font-etiqueta text-xs font-medium ${
												activo
													? "bg-navegacion text-texto-inverso"
													: completo
														? "bg-verde-ir text-texto-inverso"
														: "bg-superficie text-texto-secundario"
											}`}
										>
											{completo && !activo ? "✓" : paso.numero}
										</span>
										<span className="grid min-w-0 gap-0.5">
											<span className="text-sm font-medium text-texto">
												{paso.etiqueta}
											</span>
											<span className="text-xs text-texto-secundario">
												{paso.resumenCorto}
											</span>
										</span>
									</button>
								</li>
							)
						})}
					</ol>

					{indicacionActual && (
						<div className="grid gap-1.5 bg-fondo-niebla p-4 text-xs">
							<strong className="font-medium text-texto">
								{indicacionActual.resumen}
							</strong>
							<p className="m-0 leading-relaxed text-texto-secundario">
								{indicacionActual.detalle}
							</p>
							{indicacionActual.destino && (
								<button
									type="button"
									className="mt-1 w-fit cursor-pointer border-0 bg-transparent p-0 text-start font-etiqueta text-[11px] text-verde-ir underline underline-offset-4"
									onClick={() => cambiarPaso(indicacionActual.destino!.numero)}
								>
									{indicacionActual.destino.etiqueta} →
								</button>
							)}
						</div>
					)}
				</aside>

				<div className="grid min-w-0 gap-5">
					{aviso}
					{pasosConfiguracion.map((paso, indice) => (
						<section
							key={paso.numero}
							aria-labelledby={`configuracion-paso-${paso.numero}`}
							hidden={paso.numero !== pasoActual}
							tabIndex={-1}
							ref={(elemento) => {
								paneles.current[indice] = elemento
							}}
							className="min-w-0 focus:outline-none"
						>
							<div className="grid min-w-0 gap-4">
								<GuiaConfiguracionProyecto paso={paso} />
								{contenidos[indice]}
							</div>
						</section>
					))}

					<div className="flex flex-wrap items-center justify-between gap-3 pt-2">
						<div className="flex items-center gap-3">
							{pasoActual > 1 && (
								<button
									type="button"
									className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-control border-0 bg-superficie-menta px-4 py-2 text-sm font-normal text-texto hover:bg-superficie"
									onClick={() => cambiarPaso(pasoActual - 1)}
								>
									Atrás
								</button>
							)}
							<span className="font-etiqueta text-xs text-texto-secundario">
								Paso {pasoActual} de {totalPasos}
							</span>
						</div>

						{pasoSiguiente && (
							<button
								type="button"
								className={botonPrimario}
								onClick={() => cambiarPaso(pasoActual + 1)}
							>
								Continuar a {pasoSiguiente.etiqueta}{" "}
								<span aria-hidden="true">→</span>
							</button>
						)}
					</div>
				</div>
			</div>
		</div>
	)
}

export function WalletProyecto({
	address,
	linked,
	wrongNetwork,
	action,
	linkWallet,
}: {
	address?: string | null
	linked: boolean
	wrongNetwork: boolean
	action: AccionProyecto
	linkWallet: () => Promise<void>
}) {
	const {
		activeActor,
		isTestnetKeyring,
		connectRealWallet,
		disconnect,
	} = useWallet()
	return (
		<section className={`${panel} grid min-w-0 gap-3 text-sm`}>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className="m-0 font-marca text-lg font-normal text-texto">
					Wallet Stellar · Testnet
				</h2>
				{address && (
					<span className="rounded-control bg-info-fondo px-2 py-0.5 font-etiqueta text-[10px] text-info-texto">
						{isTestnetKeyring
							? `Keyring · ${activeActor?.label ?? "Demo"}`
							: "Wallet real"}
					</span>
				)}
			</div>
			{address ? (
				<p className="m-0 font-etiqueta text-xs break-all text-texto">
					{address} {linked && "· Vinculada"}
				</p>
			) : (
				<p className="m-0 text-texto-secundario">
					Elige una cuenta Testnet en 1 clic o conecta Varial / Freighter. Solo
					se pedirá tu firma cuando realices una acción.
				</p>
			)}
			{wrongNetwork && (
				<p
					role="status"
					className="m-0 rounded-control bg-riesgo-fondo px-3 py-2 text-xs text-riesgo-texto"
				>
					Selecciona Testnet antes de firmar.
				</p>
			)}
			<SelectorWalletInline
				busy={action.busy}
				onRun={(work, notice) => void action.run(work, notice)}
			/>
			<div className="flex flex-wrap gap-2">
				{address && !linked && (
					<button
						className={botonPrimario}
						disabled={action.busy || wrongNetwork}
						onClick={() => void action.run(linkWallet, "Wallet vinculada.")}
					>
						Vincular wallet
					</button>
				)}
				<button
					className={address ? botonSecundario : botonPrimario}
					type="button"
					disabled={action.busy}
					onClick={() => void action.run(() => connectRealWallet())}
				>
					{address ? "Usar Freighter / Varial" : "Conectar wallet Stellar"}
				</button>
				{address && (
					<button
						className={botonSecundario}
						type="button"
						disabled={action.busy}
						onClick={() => void action.run(() => disconnect())}
					>
						Desconectar wallet
					</button>
				)}
			</div>
		</section>
	)
}

export function CompartirEnlaceSala({
	joinCode,
	path,
	action,
	roles,
}: {
	joinCode?: string | null
	path: string
	action: AccionProyecto
	roles: Record<Role, string>
}) {
	const [copiado, setCopiado] = useState(false)
	const [email, setEmail] = useState("")
	const [shareRole, setShareRole] = useState<"client" | "provider" | "arbiter">(
		"client",
	)
	const [ultimoEnvio, setUltimoEnvio] = useState<string | null>(null)

	if (!joinCode) return null

	const shareUrl = `${window.location.origin}/join/${joinCode}`

	const copiarEnlace = async () => {
		await navigator.clipboard?.writeText(shareUrl).catch(() => {})
		setCopiado(true)
		window.setTimeout(() => setCopiado(false), 2000)
	}

	return (
		<section className={`${panel} grid min-w-0 gap-5 sm:p-6`}>
			<div className="grid gap-1.5">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<span className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
						Acceso rápido a la sala
					</span>
					<a
						href="http://localhost:8035"
						target="_blank"
						rel="noreferrer"
						className="font-etiqueta text-[11px] text-verde-ir underline underline-offset-4"
					>
						Abrir Mailpit (localhost:8035) →
					</a>
				</div>
				<h2 className="m-0 font-marca text-lg font-normal text-texto">
					Compartir enlace de la sala
				</h2>
				<p className="m-0 text-xs text-texto-secundario">
					Comparte este enlace para que cliente, proveedores o árbitro se unan
					y elijan su rol sin aprobaciones previas.
				</p>
			</div>

			<div className="flex flex-wrap items-center gap-2 bg-fondo-niebla p-3">
				<code className="min-w-0 flex-1 font-etiqueta text-xs break-all text-texto">
					{shareUrl}
				</code>
				<button
					type="button"
					className={botonPrimario}
					onClick={() => void copiarEnlace()}
				>
					{copiado ? "Copiado ✓" : "Copiar enlace"}
				</button>
			</div>

			<form
				className="grid gap-3 border-0 border-t border-solid border-borde/60 pt-4"
				onSubmit={(event) => {
					event.preventDefault()
					const destino = email.trim()
					void action.run(async () => {
						await roomApi<{ sent: true }>(`${path}/share-link`, {
							email: destino,
							role: shareRole,
						})
						setUltimoEnvio(destino)
						setEmail("")
					}, `Enlace enviado a ${destino} · Revisa Mailpit (http://localhost:8035).`)
				}}
			>
				<h3 className="m-0 font-marca text-base font-normal text-texto">
					Enviar enlace por correo (Mailpit)
				</h3>
				<div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-end">
					<label className="grid gap-1.5 text-xs text-texto-secundario">
						Correo destinatario
						<input
							className={`${campo} w-full`}
							type="email"
							placeholder="cliente@adenda.test"
							value={email}
							onChange={(event) => setEmail(event.target.value)}
							required
						/>
					</label>
					<label className="grid gap-1.5 text-xs text-texto-secundario">
						Rol sugerido
						<select
							className={`${campo} w-full`}
							value={shareRole}
							onChange={(event) =>
								setShareRole(
									event.target.value as "client" | "provider" | "arbiter",
								)
							}
						>
							{(["client", "provider", "arbiter"] as const).map((role) => (
								<option key={role} value={role}>
									{roles[role]}
								</option>
							))}
						</select>
					</label>
					<button
						type="submit"
						className={botonSecundario}
						disabled={action.busy}
					>
						Enviar enlace
					</button>
				</div>
				{ultimoEnvio && (
					<p
						role="status"
						className="m-0 flex flex-wrap items-center gap-2 rounded-control bg-exito-fondo px-3 py-2 text-xs text-exito-texto"
					>
						<span>
							Correo enviado a <strong>{ultimoEnvio}</strong> en Mailpit.
						</span>
						<a
							href="http://localhost:8035"
							target="_blank"
							rel="noreferrer"
							className="font-etiqueta text-exito-texto underline underline-offset-4"
						>
							Ver en http://localhost:8035 →
						</a>
					</p>
				)}
			</form>
		</section>
	)
}

export function InvitarProyecto({
	path,
	action,
	roles,
}: {
	path: string
	action: AccionProyecto
	roles: Record<Role, string>
}) {
	const [email, setEmail] = useState("")
	const [inviteRole, setInviteRole] = useState<Role>("client")
	return (
		<form
			className={`${panel} grid min-w-0 gap-4 sm:p-6`}
			onSubmit={(event) => {
				event.preventDefault()
				void action.run(async () => {
					await roomApi(`${path}/invitations`, { email, role: inviteRole })
					setEmail("")
				}, "Invitación enviada.")
			}}
		>
			<h2 className="m-0 font-marca text-lg font-normal text-texto">
				Invitar al proyecto
			</h2>
			<label className="grid gap-1.5 text-xs text-texto-secundario">
				Correo de la persona invitada
				<input
					className={`${campo} w-full`}
					value={email}
					type="email"
					onChange={(event) => setEmail(event.target.value)}
					required
				/>
			</label>
			<label className="grid gap-1.5 text-xs text-texto-secundario">
				Rol
				<select
					className={`${campo} w-full`}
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
			<button className={`${botonPrimario} w-fit`} disabled={action.busy}>
				Enviar invitación
			</button>
		</form>
	)
}

export function MiembrosProyecto({
	room,
	path,
	action,
	roles,
}: {
	room: Room
	path: string
	action: AccionProyecto
	roles: Record<Role, string>
}) {
	return (
		<section className={`${panel} grid min-w-0 gap-3 text-sm`}>
			<h2 className="m-0 font-marca text-lg font-normal text-texto">
				Miembros del proyecto
			</h2>
			<ul className="m-0 grid list-none divide-y divide-borde/50 p-0">
				{room.members.map((member) => (
					<li
						key={member.userId}
						className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
					>
						<div className="flex min-w-0 flex-wrap items-center gap-2">
							<span className="min-w-0 wrap-anywhere text-texto">
								{member.email}
							</span>
							<span className="rounded-control bg-info-fondo px-2 py-0.5 text-xs text-info-texto">
								{roles[member.role] || member.role}
							</span>
						</div>
						{room.role === "business" && member.role !== "business" && (
							<button
								type="button"
								className={botonSecundario}
								disabled={action.busy}
								onClick={() => {
									if (window.confirm(`¿Quitar el acceso a ${member.email}?`)) {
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
					</li>
				))}
			</ul>
		</section>
	)
}
