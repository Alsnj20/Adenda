import { Networks } from "@stellar-scaffold/app-lib/sdk"
import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { useWallet } from "../../../hooks/useWallet"
import { shortAddr } from "../../../lib/adenda-format"
import { botonPrimario, panel } from "../../../styles/controles"
import { AccesoEmpresa, type useEstadoEmpresa } from "../AccesoEmpresa"
import { ActionMessage, useRoomAction } from "../room-ui"
import { SelectorWalletInline } from "../SelectorWalletHibrida"
import { reiniciarTourBienvenida } from "../TourBienvenida"
import { rolesProyecto, useProyectosSala } from "./ProyectosSala"

function iniciales(correo: string): string {
	const local = correo.split("@")[0] ?? "AD"
	const partes = local.split(/[._-]+/).filter(Boolean)
	if (partes.length >= 2) {
		return `${partes[0]?.[0] ?? ""}${partes[1]?.[0] ?? ""}`.toUpperCase()
	}
	return local.slice(0, 2).toUpperCase()
}

function nombreVisible(correo: string): string {
	const local = correo.split("@")[0] ?? correo
	return local.charAt(0).toUpperCase() + local.slice(1)
}

export function ConfiguracionSalas({
	userId,
	correo,
	solicitud,
}: {
	userId: string
	correo: string
	solicitud: ReturnType<typeof useEstadoEmpresa>
}) {
	const {
		address,
		networkPassphrase,
		activeActor,
		isTestnetKeyring,
		connectRealWallet,
		disconnect,
	} = useWallet()
	const navigate = useNavigate()
	const proyectos = useProyectosSala(userId).data?.projects
	const wallet = useRoomAction()
	const [copiado, setCopiado] = useState(false)

	const estadoEmpresa = solicitud.data?.status
	const rolCuenta =
		estadoEmpresa === "approved"
			? "Empresa · Aprobada"
			: estadoEmpresa === "pending"
				? "Solicitud en revisión"
				: "Participante"

	const copiarDireccion = async () => {
		if (!address) return
		await navigator.clipboard?.writeText(address).catch(() => {})
		setCopiado(true)
		setTimeout(() => setCopiado(false), 1800)
	}

	const botonSuave =
		"inline-flex min-h-9 cursor-pointer items-center justify-center rounded-control border-0 bg-fondo-niebla px-3.5 py-1.5 text-xs font-normal text-texto transition-colors hover:bg-borde/60"

	return (
		<div className="grid gap-6">
			<header className="flex flex-wrap items-end justify-between gap-3">
				<div className="grid gap-1">
					<h1 className="m-0 font-marca text-[clamp(1.65rem,3vw,2rem)] leading-tight font-normal text-texto">
						Configuración
					</h1>
					<span className="font-etiqueta text-xs text-texto-secundario">
						adenda / configuracion
					</span>
				</div>
				<button
					type="button"
					className={botonSuave}
					onClick={() => {
						reiniciarTourBienvenida(userId)
						void navigate("/overview")
					}}
				>
					Ver guía rápida
				</button>
			</header>

			<div className="grid items-start gap-5 lg:grid-cols-2">
				<div className="grid gap-5">
					<section
						className={`${panel} grid gap-5`}
						aria-labelledby="datos-cuenta-titulo"
					>
						<div className="grid gap-1">
							<span className="font-etiqueta text-[11px] tracking-wider text-texto-secundario uppercase">
								Cuenta
							</span>
							<h2
								id="datos-cuenta-titulo"
								className="m-0 font-marca text-lg font-normal text-texto"
							>
								Datos
							</h2>
						</div>

						<div className="flex items-center gap-3.5">
							<span className="inline-flex size-12 shrink-0 items-center justify-center bg-accion font-marca text-lg font-normal text-accion-texto">
								{iniciales(correo)}
							</span>
							<div className="grid min-w-0 gap-0.5 leading-snug">
								<span className="text-base font-normal text-texto">
									{nombreVisible(correo)}
								</span>
								<span className="text-xs text-texto-secundario">
									{rolCuenta}
								</span>
								<span className="font-etiqueta text-xs break-all text-texto-secundario">
									{correo}
								</span>
							</div>
						</div>

						<dl className="m-0 grid gap-2.5 text-sm">
							<div className="flex items-center justify-between gap-4">
								<dt className="text-texto-secundario">Nombre</dt>
								<dd className="m-0 font-etiqueta text-xs text-texto">
									{nombreVisible(correo)}
								</dd>
							</div>
							<div className="flex items-center justify-between gap-4">
								<dt className="text-texto-secundario">Correo</dt>
								<dd className="m-0 font-etiqueta text-xs break-all text-texto">
									{correo}
								</dd>
							</div>
							<div className="flex items-center justify-between gap-4">
								<dt className="text-texto-secundario">Acceso</dt>
								<dd className="m-0 font-etiqueta text-xs text-texto">
									{rolCuenta}
								</dd>
							</div>
						</dl>
					</section>

					<section
						className={`${panel} grid gap-4`}
						aria-labelledby="wallet-cuenta-titulo"
					>
						<h2
							id="wallet-cuenta-titulo"
							className="m-0 font-marca text-lg font-normal text-texto"
						>
							Billetera
						</h2>

						<div className="flex flex-wrap items-center justify-between gap-3 text-sm">
							<div className="flex min-w-0 items-center gap-2">
								<span className="text-texto-secundario">
									{isTestnetKeyring
										? `Keyring · ${activeActor?.label ?? "Demo"}`
										: "Varial / Freighter"}
								</span>
								<span
									aria-hidden="true"
									className={`size-2 shrink-0 rounded-full ${address ? "bg-accion" : "bg-borde"}`}
								/>
								<span className="font-etiqueta text-xs text-texto">
									{address ? shortAddr(address) : "Sin conectar"}
								</span>
							</div>
							{address && (
								<button
									type="button"
									className={botonSuave}
									onClick={() => void copiarDireccion()}
								>
									{copiado ? "Copiada" : "Copiar"}
								</button>
							)}
						</div>

						<SelectorWalletInline
							busy={wallet.busy}
							onRun={(work, notice) => void wallet.run(work, notice)}
						/>

						<div className="flex flex-wrap items-center gap-2.5 text-sm">
							<span className="text-texto-secundario">Red</span>
							<span className="rounded-control bg-info-fondo px-2.5 py-0.5 text-xs text-info-texto">
								Testnet
							</span>
							{address &&
								networkPassphrase &&
								networkPassphrase !== Networks.TESTNET && (
									<span
										role="status"
										className="rounded-control bg-riesgo-fondo px-2 py-0.5 text-xs text-riesgo-texto"
									>
										Cambia a Testnet en tu wallet
									</span>
								)}
						</div>

						<ActionMessage error={wallet.error} />

						<div className="flex flex-wrap items-center gap-3">
							<button
								type="button"
								className={address ? botonSuave : botonPrimario}
								disabled={wallet.busy}
								onClick={() => void wallet.run(() => connectRealWallet())}
							>
								{address ? "Usar Freighter / Varial" : "Conectar wallet"}
							</button>
							{address && (
								<button
									type="button"
									className={botonSuave}
									disabled={wallet.busy}
									onClick={() => void wallet.run(() => disconnect())}
								>
									Desconectar
								</button>
							)}
						</div>

						<p className="m-0 font-etiqueta text-[11px] text-texto-secundario">
							La vinculación on-chain se firma dentro de cada proyecto.
						</p>
					</section>
				</div>

				<div className="grid gap-5">
					<section
						className={`${panel} grid gap-4`}
						aria-labelledby="roles-cuenta-titulo"
					>
						<h2
							id="roles-cuenta-titulo"
							className="m-0 font-marca text-lg font-normal text-texto"
						>
							Mis roles
						</h2>

						{Boolean(proyectos?.length) ? (
							<ul className="m-0 grid list-none divide-y divide-borde/50 p-0">
								{proyectos?.map((proyecto) => (
									<li
										key={proyecto.project_id}
										className="flex flex-wrap items-center gap-3 py-3 text-sm first:pt-0 last:pb-0"
									>
										<Link
											to={`/rooms/${proyecto.project_id}`}
											className="min-w-0 font-normal wrap-anywhere text-texto no-underline hover:underline"
										>
											{proyecto.name}
										</Link>
										{proyecto.role && (
											<span className="rounded-control bg-info-fondo px-2.5 py-0.5 text-xs font-normal text-info-texto">
												{rolesProyecto[proyecto.role]}
											</span>
										)}
									</li>
								))}
							</ul>
						) : (
							<p className="m-0 text-sm text-texto-secundario">
								Todavía no participas en ningún proyecto. Cuando crees uno o
								aceptes una invitación aparecerá aquí con tu rol.
							</p>
						)}
					</section>

					<AccesoEmpresa userId={userId} solicitud={solicitud} />
				</div>
			</div>
		</div>
	)
}
