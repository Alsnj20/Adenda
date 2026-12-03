import {
	connectWallet,
	disconnectWallet,
	stellarNetwork,
} from "@stellar-scaffold/app-lib"
import { type FormEvent, useState } from "react"
import { Link } from "react-router-dom"
import { SeccionDestinosAvisos } from "../features/configuracion/SeccionDestinosAvisos"
import {
	ROLES_PERSPECTIVA,
	rolesEnProyecto,
	type RolPerspectiva,
} from "../features/perspectiva/modelo"
import { usePerspectiva } from "../features/perspectiva/usePerspectiva"
import { useProyectos } from "../features/proyectos/useProyectos"
import { useNotification } from "../hooks/useNotification"
import { useAllProjectsMeta } from "../hooks/useProjectMeta"
import { useWallet } from "../hooks/useWallet"
import { shortAddr } from "../lib/adenda-format"
import { botonPrimario, campo, panel } from "../styles/controles"

export default function ConfiguracionPage() {
	const { address, isTestnetKeyring } = useWallet()
	const { consulta } = useProyectos()
	const { getMeta } = useAllProjectsMeta()
	const { addNotification } = useNotification()
	const { perfil, guardarPerfil } = usePerspectiva()

	const [nombre, setNombre] = useState(perfil.nombre)
	const [correo, setCorreo] = useState(perfil.correo)
	const [rolPredet, setRolPredet] = useState<RolPerspectiva>(
		perfil.rolPredeterminado,
	)

	const proyectos = consulta.data?.proyectos ?? []

	function guardarCuenta(evento: FormEvent<HTMLFormElement>) {
		evento.preventDefault()
		guardarPerfil({
			nombre: nombre.trim() || "Equipo Adenda",
			correo: correo.trim(),
			rolPredeterminado: rolPredet,
		})
		addNotification(
			"Datos de cuenta guardados localmente (endpoint /api/profile pendiente).",
			"success",
		)
	}

	async function copiarWallet() {
		if (!address) return
		try {
			await navigator.clipboard.writeText(address)
			addNotification(`Wallet copiada (${shortAddr(address)})`, "success")
		} catch {
			addNotification("No se pudo copiar la wallet.", "error")
		}
	}

	return (
		<div className="grid gap-6 text-texto">
			<header>
				<span className="font-etiqueta text-xs font-semibold tracking-wider text-texto-secundario uppercase">
					Cuenta y preferencias
				</span>
				<h1 className="m-0 font-marca text-[clamp(1.85rem,3.5vw,2.5rem)] leading-tight font-medium">
					Configuración
				</h1>
				<p className="m-0 mt-1 text-sm text-texto-secundario">
					Ajustes compartidos entre vistas de Empresa, Cliente y Subcontratista.
				</p>
			</header>

			<div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
				<form onSubmit={guardarCuenta} className={`${panel} grid gap-4`}>
					<h2 className="m-0 font-marca text-lg font-bold">Datos de cuenta</h2>
					<label className="grid gap-1 text-xs font-semibold">
						Nombre
						<input
							className={campo}
							value={nombre}
							onChange={(e) => setNombre(e.target.value)}
						/>
					</label>
					<label className="grid gap-1 text-xs font-semibold">
						Correo
						<input
							className={campo}
							type="email"
							placeholder="ada@empresa.pe"
							value={correo}
							onChange={(e) => setCorreo(e.target.value)}
						/>
					</label>
					<label className="grid gap-1 text-xs font-semibold">
						Rol predeterminado al ingresar
						<select
							className={campo}
							value={rolPredet}
							onChange={(e) => setRolPredet(e.target.value as RolPerspectiva)}
						>
							{(
								Object.entries(ROLES_PERSPECTIVA) as [
									RolPerspectiva,
									(typeof ROLES_PERSPECTIVA)[RolPerspectiva],
								][]
							).map(([clave, info]) => (
								<option key={clave} value={clave}>
									{info.etiqueta} ({info.descripcion})
								</option>
							))}
						</select>
					</label>
					<div className="flex justify-end">
						<button type="submit" className={`${botonPrimario} cursor-pointer`}>
							Guardar
						</button>
					</div>
				</form>

				<section className={`${panel} grid gap-4`}>
					<h2 className="m-0 font-marca text-lg font-bold">Billetera y red</h2>
					<div className="grid gap-2 rounded-control bg-navegacion p-4 text-texto-inverso">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<span className="font-etiqueta text-xs text-accion">
								{isTestnetKeyring
									? "PERFIL TESTNET KEYRING"
									: "FREIGHTER / WALLETSKIT"}
							</span>
							<span className="rounded-control bg-panel px-2 py-0.5 font-etiqueta text-[11px] text-texto-inverso-suave">
								{stellarNetwork}
							</span>
						</div>
						<p className="m-0 font-etiqueta text-sm break-all">
							{address || "Sin wallet conectada"}
						</p>
						<div className="mt-2 flex flex-wrap gap-2">
							{address && (
								<button
									type="button"
									onClick={() => void copiarWallet()}
									className="min-h-9 cursor-pointer rounded-control border border-solid border-texto-inverso/20 bg-panel px-3 py-1 text-xs font-semibold text-texto-inverso hover:border-accion/60"
								>
									Copiar
								</button>
							)}
							{!isTestnetKeyring && (
								<>
									<button
										type="button"
										onClick={() => void connectWallet()}
										className="min-h-9 cursor-pointer rounded-control border border-solid border-texto-inverso/20 bg-panel px-3 py-1 text-xs font-semibold text-texto-inverso hover:border-accion/60"
									>
										Cambiar wallet
									</button>
									{address && (
										<button
											type="button"
											onClick={() => void disconnectWallet()}
											className="min-h-9 cursor-pointer rounded-control border border-solid border-riesgo-fondo/30 bg-panel px-3 py-1 text-xs font-semibold text-riesgo-fondo"
										>
											Desconectar
										</button>
									)}
								</>
							)}
						</div>
					</div>

					<div className="grid gap-2">
						<h3 className="m-0 font-marca text-sm font-bold">
							Mis roles detectados on-chain
						</h3>
						{proyectos.length === 0 ? (
							<p className="m-0 text-xs text-texto-secundario">
								Sin proyectos cargados para inspeccionar roles.
							</p>
						) : (
							<ul className="m-0 grid list-none gap-1.5 p-0 text-xs">
								{proyectos.map((item) => {
									const roles = rolesEnProyecto(item, address)
									return (
										<li
											key={item.id.toString()}
											className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-borde bg-fondo px-3 py-2"
										>
											<Link
												to={`/p/${item.id.toString()}`}
												className="font-semibold text-texto no-underline hover:underline"
											>
												{getMeta(item.id)?.name ||
													`Proyecto #${item.id.toString()}`}
											</Link>
											<span className="bg-info-fondo px-2 py-0.5 text-info-texto">
												{roles.length ? roles.join(" · ") : "Observador"}
											</span>
										</li>
									)
								})}
							</ul>
						)}
					</div>
				</section>

				<SeccionDestinosAvisos proyectos={proyectos} />
			</div>
		</div>
	)
}
