import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import {
	Link,
	Navigate,
	NavLink,
	Route,
	Routes,
	useLocation,
	useMatch,
	useNavigate,
} from "react-router-dom"
import {
	IconoBuscar,
	IconoConfiguracion,
	IconoOverview,
	IconoProyectos,
	IconoSalir,
	IconoSquads,
	IconoTesoreria,
} from "../../components/IconosNav"
import { MarcoAdenda, estadoNav } from "../../components/MarcoAdenda"
import { useWallet } from "../../hooks/useWallet"
import LandingPage from "../../pages/LandingPage"
import { useEstadoEmpresa } from "./AccesoEmpresa"
import { AccesoSala } from "./AccesoSala"
import { MisProyectos } from "./MisProyectos"
import { roomApi } from "./room-api"
import { ActionMessage, useRoomAction } from "./room-ui"
import { RoomPage } from "./RoomPage"
import { SelectorWalletTopbar } from "./SelectorWalletHibrida"
import { ConfiguracionSalas } from "./secciones/ConfiguracionSalas"
import { ResumenSalas } from "./secciones/ResumenSalas"
import { SquadsSalas } from "./secciones/SquadsSalas"
import { TesoreriaSalas } from "./secciones/TesoreriaSalas"

type Session = { user: { id: string; email: string } } | null

const seccionesPrincipales = [
	{ ruta: "/overview", etiqueta: "Overview", Icono: IconoOverview },
	{ ruta: "/proyectos", etiqueta: "Proyectos", Icono: IconoProyectos },
	{ ruta: "/tesoreria", etiqueta: "Tesorería", Icono: IconoTesoreria },
	{ ruta: "/squads", etiqueta: "Squads", Icono: IconoSquads },
] as const

function inicialesDeCorreo(email: string): string {
	const local = email.split("@")[0] ?? "AD"
	const partes = local.split(/[._-]+/).filter(Boolean)
	if (partes.length >= 2) {
		return `${partes[0]?.[0] ?? ""}${partes[1]?.[0] ?? ""}`.toUpperCase()
	}
	return local.slice(0, 2).toUpperCase()
}

function nombreDeCorreo(email: string): string {
	const local = email.split("@")[0] ?? email
	return local.charAt(0).toUpperCase() + local.slice(1)
}

export function RoomApp() {
	const location = useLocation()
	const session = useQuery({
		queryKey: ["session"],
		queryFn: () => roomApi<Session>("/api/auth/get-session"),
	})
	const destinoPendiente = `${location.pathname}${location.search}`
	const authDestino =
		destinoPendiente &&
		destinoPendiente !== "/" &&
		destinoPendiente !== "/auth" &&
		destinoPendiente !== "/registro"
			? `/auth?next=${encodeURIComponent(destinoPendiente)}`
			: "/auth"

	return (
		<Routes>
			<Route path="/" element={<LandingPage roomWorkflow />} />
			<Route path="/auth" element={<AccesoSala session={session.data} />} />
			<Route path="/invite" element={<AccesoSala session={session.data} />} />
			<Route
				path="/registro"
				element={
					<Navigate
						to={session.data ? "/proyectos" : "/auth?next=%2Fproyectos"}
						replace
					/>
				}
			/>
			<Route
				path="*"
				element={
					session.isPending ? (
						<div className="flex min-h-dvh items-center justify-center bg-fondo-niebla p-6">
							<p
								role="status"
								className="m-0 font-etiqueta text-sm text-texto-secundario"
							>
								Cargando sesión…
							</p>
						</div>
					) : session.isError ? (
						<div className="flex min-h-dvh items-center justify-center bg-fondo-niebla p-6">
							<div
								role="alert"
								className="grid max-w-md gap-4 bg-superficie p-6 text-texto"
							>
								<h1 className="m-0 font-marca text-xl font-normal">
									No pudimos conectar con Adenda
								</h1>
								<p className="m-0 text-sm text-texto-secundario">
									{session.error.message}
								</p>
								<div className="flex flex-wrap gap-3">
									<button
										type="button"
										onClick={() => void session.refetch()}
										className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-control border-0 bg-accion px-4 py-2 text-sm font-medium text-accion-texto"
									>
										Reintentar
									</button>
									<Link
										to="/"
										className="inline-flex min-h-10 items-center justify-center rounded-control bg-fondo-niebla px-4 py-2 text-sm text-texto no-underline"
									>
										Volver al inicio
									</Link>
								</div>
							</div>
						</div>
					) : session.data ? (
						<Workspace session={session.data} />
					) : (
						<Navigate to={authDestino} replace />
					)
				}
			/>
		</Routes>
	)
}

function Workspace({ session }: { session: NonNullable<Session> }) {
	const queryClient = useQueryClient()
	const action = useRoomAction()
	const navigate = useNavigate()
	const location = useLocation()
	const { disconnect } = useWallet()
	const [busquedaTop, setBusquedaTop] = useState("")
	const enProyecto = Boolean(useMatch("/rooms/:id"))
	const solicitud = useEstadoEmpresa(session.user.id)
	const empresa = solicitud.data?.status === "approved"

	const tituloSeccion = enProyecto
		? "Proyecto"
		: location.pathname.startsWith("/proyectos")
			? "Proyectos"
			: location.pathname.startsWith("/tesoreria")
				? "Tesorería"
				: location.pathname.startsWith("/squads")
					? "Squads"
					: location.pathname.startsWith("/configuracion")
						? "Configuración"
						: "Overview"

	const nombreCorto = nombreDeCorreo(session.user.email)
	const iniciales = inicialesDeCorreo(session.user.email)

	const cerrarSesion = () =>
		void action.run(async () => {
			await roomApi("/api/auth/sign-out", {})
			await disconnect().catch(() => {})
			queryClient.clear()
			window.location.replace("/auth")
		})

	return (
		<MarcoAdenda
			destinoMarca="/overview"
			titulo={
				<div className="flex items-center gap-4">
					<span className="text-sm font-normal text-texto-secundario">
						{tituloSeccion}
					</span>
					<form
						className="flex h-9 items-center bg-superficie"
						onSubmit={(event) => {
							event.preventDefault()
							const q = busquedaTop.trim()
							void navigate(
								q ? `/proyectos?q=${encodeURIComponent(q)}` : "/proyectos",
							)
						}}
					>
						<input
							type="search"
							aria-label="Buscar proyecto"
							placeholder="Buscar proyecto..."
							value={busquedaTop}
							onChange={(event) => setBusquedaTop(event.target.value)}
							className="h-full w-48 rounded-none border-0 bg-transparent px-3 text-xs text-texto placeholder:text-texto-secundario/80 focus:outline-none"
						/>
						<button
							type="submit"
							aria-label="Buscar"
							title="Buscar proyecto"
							className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-none border-0 bg-transparent text-texto-secundario transition-colors hover:bg-fondo hover:text-texto"
						>
							<IconoBuscar />
						</button>
					</form>
				</div>
			}
			navegacion={(cerrar, colapsado) => (
				<nav className="grid gap-1" aria-label="Navegación principal">
					{seccionesPrincipales.map(({ ruta, etiqueta, Icono }) => (
						<NavLink
							key={ruta}
							to={ruta}
							title={colapsado ? etiqueta : undefined}
							className={({ isActive }) =>
								estadoNav(isActive || (ruta === "/proyectos" && enProyecto))
							}
							onClick={cerrar}
						>
							<Icono />
							{!colapsado && <span>{etiqueta}</span>}
						</NavLink>
					))}

					<div className="my-3 border-0 border-t border-solid border-texto-inverso/10" />

					<NavLink
						to="/configuracion"
						title={colapsado ? "Configuración" : undefined}
						className={({ isActive }) => estadoNav(isActive)}
						onClick={cerrar}
					>
						<IconoConfiguracion />
						{!colapsado && <span>Configuración</span>}
					</NavLink>
				</nav>
			)}
			perfil={(colapsado) => (
				<div className="flex items-center justify-between gap-2.5 px-1">
					<div className="flex min-w-0 items-center gap-2.5">
						<span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accion font-etiqueta text-xs font-medium text-accion-texto">
							{iniciales}
						</span>
						{!colapsado && (
							<div className="grid min-w-0 leading-tight">
								<span className="truncate text-sm font-normal text-texto-inverso">
									{nombreCorto}
								</span>
								<span className="truncate text-xs text-texto-inverso-suave">
									{empresa ? "Empresa" : session.user.email}
								</span>
							</div>
						)}
					</div>
					{!colapsado && (
						<button
							type="button"
							title="Cerrar sesión"
							aria-label="Cerrar sesión"
							disabled={action.busy}
							onClick={cerrarSesion}
							className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-texto-inverso-suave hover:bg-panel hover:text-texto-inverso"
						>
							<IconoSalir />
						</button>
					)}
				</div>
			)}
			cuenta={
				<div className="flex min-w-0 flex-wrap items-center justify-end gap-2.5">
					<SelectorWalletTopbar
						busy={action.busy}
						onRun={(work, notice) => void action.run(work, notice)}
					/>
					<Link
						to="/proyectos"
						title="Ir a proyectos"
						aria-label="Ir a proyectos"
						className="inline-flex size-9 items-center justify-center rounded-control bg-accion font-etiqueta text-base font-medium text-accion-texto no-underline hover:bg-accion/85"
					>
						+
					</Link>
				</div>
			}
		>
			<ActionMessage error={action.error} />
			<Routes>
				<Route
					path="/overview"
					element={
						<ResumenSalas
							userId={session.user.id}
							correo={session.user.email}
							empresa={empresa}
						/>
					}
				/>
				<Route
					path="/tesoreria"
					element={<TesoreriaSalas userId={session.user.id} />}
				/>
				<Route
					path="/squads"
					element={<SquadsSalas userId={session.user.id} />}
				/>
				<Route
					path="/configuracion"
					element={
						<ConfiguracionSalas
							userId={session.user.id}
							correo={session.user.email}
							solicitud={solicitud}
						/>
					}
				/>
				<Route
					path="/proyectos"
					element={<MisProyectos userId={session.user.id} empresa={empresa} />}
				/>
				<Route
					path="/rooms/:id"
					element={<RoomPage userId={session.user.id} />}
				/>
				<Route path="*" element={<Navigate to="/overview" replace />} />
			</Routes>
		</MarcoAdenda>
	)
}
