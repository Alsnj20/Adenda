import { connectWallet, disconnectWallet } from "@stellar-scaffold/app-lib"
import { type ReactNode, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { shortAddr } from "../../lib/adenda-format"
import {
	botonPrimario,
	botonSecundario,
	campo,
	panel,
} from "../../styles/controles"
import { claseBadgeRol } from "./colorRol"
import {
	type EstadoAlcance,
	GuiaConfiguracionProyecto,
	indicacionesConfiguracion,
	pasosConfiguracion,
} from "./GuiaConfiguracionProyecto"
import { type Role, type Room, roomApi } from "./room-api"
import type { useRoomAction } from "./room-ui"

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
	const destinoActual = indicacionActual.destino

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
							{destinoActual && (
								<button
									type="button"
									className="mt-1 w-fit cursor-pointer border-0 bg-transparent p-0 text-start font-etiqueta text-[11px] text-verde-ir underline underline-offset-4"
									onClick={() => cambiarPaso(destinoActual.numero)}
								>
									{destinoActual.etiqueta} →
								</button>
							)}
						</div>
					)}
				</aside>

				<div className="grid min-w-0 gap-5">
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

					{aviso}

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
	return (
		<section className={`${panel} grid min-w-0 gap-3 text-sm`}>
			<h2 className="m-0 font-marca text-lg font-normal text-texto">
				Wallet Stellar · Testnet
			</h2>
			{address ? (
				<p className="m-0 font-etiqueta text-xs break-all text-texto">
					{address} {linked && "· Vinculada"}
				</p>
			) : (
				<p className="m-0 text-texto-secundario">
					Conecta Varial u otra wallet Stellar y selecciona Testnet. Solo se
					pedirá tu firma cuando realices una acción.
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
			<div className="flex flex-wrap gap-2">
				{!address ? (
					<button
						type="button"
						className={botonPrimario}
						disabled={action.busy}
						onClick={() => void action.run(() => connectWallet())}
					>
						Conectar wallet Stellar
					</button>
				) : (
					<>
						{!linked && (
							<button
								type="button"
								className={botonPrimario}
								disabled={action.busy || wrongNetwork}
								onClick={() => void action.run(linkWallet, "Wallet vinculada.")}
							>
								Vincular wallet
							</button>
						)}
						<button
							className={botonSecundario}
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
	const [wallet, setWallet] = useState("")
	return (
		<form
			className={`${panel} grid min-w-0 gap-4 sm:p-6`}
			onSubmit={(event) => {
				event.preventDefault()
				void action.run(async () => {
					await roomApi(`${path}/invitations`, {
						email,
						role: inviteRole,
						wallet: wallet.trim(),
					})
					setEmail("")
					setWallet("")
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
				Wallet invitada (opcional)
				<input
					className={`${campo} w-full font-mono`}
					value={wallet}
					spellCheck={false}
					autoComplete="off"
					placeholder="G…"
					onChange={(event) => setWallet(event.target.value)}
				/>
				<span>
					Opcional · Dirección Stellar G… de 56 caracteres. Solo identifica al
					invitado y pre-rellena el cobro; el pago siempre va al payee del nodo.
				</span>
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
			<button
				type="submit"
				className={`${botonPrimario} w-fit`}
				disabled={action.busy}
			>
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
				{room.members.map((member) => {
					const coincide =
						member.invitedWallet != null &&
						member.wallets.includes(member.invitedWallet)
					const distinta =
						member.invitedWallet != null &&
						member.wallets.length > 0 &&
						!coincide
					return (
						<li
							key={member.userId}
							className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
						>
							<div className="grid min-w-0 gap-1">
								<div className="flex min-w-0 flex-wrap items-center gap-2">
									<span className="min-w-0 wrap-anywhere text-texto">
										{member.email}
									</span>
									<span
										className={`rounded-control px-2.5 py-0.5 text-xs font-medium ${claseBadgeRol(member.role)}`}
									>
										{roles[member.role] || member.role}
									</span>
									{coincide && (
										<span className="rounded-control bg-exito-fondo px-2 py-0.5 text-xs text-exito-texto">
											Coincide con la wallet invitada
										</span>
									)}
									{distinta && (
										<span
											role="alert"
											className="rounded-control bg-riesgo-fondo px-2 py-0.5 text-xs font-semibold text-riesgo-texto"
										>
											No coincide con la wallet invitada
										</span>
									)}
								</div>
								{member.invitedWallet && (
									<span className="font-mono text-xs text-texto-secundario">
										Wallet invitada: {shortAddr(member.invitedWallet)}
									</span>
								)}
							</div>
							{room.role === "business" && member.role !== "business" && (
								<button
									type="button"
									className={botonSecundario}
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
						</li>
					)
				})}
			</ul>
			{(room.pendingInvitations?.length ?? 0) > 0 && (
				<div className="grid gap-2 border-0 border-t border-solid border-borde/50 pt-3">
					<h3 className="m-0 font-etiqueta text-xs text-texto-secundario uppercase">
						Invitaciones pendientes ({room.pendingInvitations?.length})
					</h3>
					<ul className="m-0 grid list-none gap-1.5 p-0">
						{room.pendingInvitations?.map((invitacion) => (
							<li
								key={`${invitacion.email}-${invitacion.role}`}
								className="flex min-w-0 flex-wrap items-center gap-2 text-xs"
							>
								<span className="min-w-0 wrap-anywhere font-semibold text-texto">
									{invitacion.email}
								</span>
								<span
									className={`rounded-control px-2 py-0.5 text-[11px] font-medium ${claseBadgeRol(invitacion.role)}`}
								>
									{roles[invitacion.role] || invitacion.role}
								</span>
								{invitacion.wallet ? (
									<span className="font-mono text-texto-secundario">
										Wallet invitada: {shortAddr(invitacion.wallet)}
									</span>
								) : (
									<span className="text-texto-secundario">
										Sin wallet invitada
									</span>
								)}
							</li>
						))}
					</ul>
				</div>
			)}
		</section>
	)
}
