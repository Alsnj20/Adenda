import { labPrefix } from "@stellar-scaffold/app-lib"
import { useState } from "react"
import {
	Link,
	NavLink,
	Outlet,
	Route,
	Routes,
	useMatch,
} from "react-router-dom"
import { ActorSwitcher } from "./components/ActorSwitcher"
import ConnectAccount from "./components/ConnectAccount"
import { ROLES_PERSPECTIVA } from "./features/perspectiva/modelo"
import { SwitchPerspectiva } from "./features/perspectiva/SwitchPerspectiva"
import {
	PerspectivaProvider,
	usePerspectiva,
} from "./features/perspectiva/usePerspectiva"
import { AmendmentPage } from "./pages/AmendmentPage"
import AuthPage from "./pages/AuthPage"
import ClienteProyectoPage from "./pages/ClienteProyectoPage"
import ConfiguracionPage from "./pages/ConfiguracionPage"
import Debug from "./pages/Debug"
import DepositosClientePage from "./pages/DepositosClientePage"
import DineroProyectoPage from "./pages/DineroProyectoPage"
import HitosProyectoPage from "./pages/HitosProyectoPage"
import Home from "./pages/Home"
import LandingPage from "./pages/LandingPage"
import MisCobrosPage from "./pages/MisCobrosPage"
import MisEntregablesPage from "./pages/MisEntregablesPage"
import OverviewClientePage from "./pages/OverviewClientePage"
import OverviewEmpresaPage from "./pages/OverviewEmpresaPage"
import OverviewSubcontratistaPage from "./pages/OverviewSubcontratistaPage"
import ProjectPage from "./pages/ProjectPage"
import RegistroWizardPage from "./pages/RegistroWizardPage"
import SetupPage from "./pages/SetupPage"
import SquadsPage from "./pages/SquadsPage"
import TesoreriaPage from "./pages/TesoreriaPage"
import { RoomApp } from "./features/rooms/RoomApp"
import { demoMode } from "./providers/WalletProvider"

function App() {
	if (!demoMode) return <RoomApp />
	return (
		<PerspectivaProvider>
			<Routes>
				<Route path="/" element={<LandingPage />} />
				<Route path="/auth" element={<AuthPage />} />
				<Route path="/registro" element={<RegistroWizardPage />} />

				<Route element={<AppLayout />}>
					<Route path="/overview" element={<OverviewEmpresaPage />} />
					<Route path="/proyectos" element={<Home />} />
					<Route path="/setup" element={<SetupPage />} />
					<Route path="/tesoreria" element={<TesoreriaPage />} />
					<Route path="/squads" element={<SquadsPage />} />
					<Route path="/p/:pid" element={<ProjectPage />} />
					<Route path="/p/:pid/dinero" element={<DineroProyectoPage />} />
					<Route path="/p/:pid/hitos" element={<HitosProyectoPage />} />
					<Route path="/p/:pid/a/:aid" element={<AmendmentPage />} />

					<Route path="/cliente" element={<OverviewClientePage />} />
					<Route path="/cliente/p/:pid" element={<ClienteProyectoPage />} />
					<Route path="/cliente/depositos" element={<DepositosClientePage />} />
					<Route
						path="/cliente/p/:pid/depositos"
						element={<DepositosClientePage />}
					/>

					<Route
						path="/subcontratista"
						element={<OverviewSubcontratistaPage />}
					/>
					<Route
						path="/subcontratista/entregables"
						element={<MisEntregablesPage />}
					/>
					<Route path="/subcontratista/cobros" element={<MisCobrosPage />} />

					<Route path="/configuracion" element={<ConfiguracionPage />} />
					<Route path="/debug" element={<Debug />} />
					<Route path="/debug/:contractName" element={<Debug />} />
				</Route>
			</Routes>
		</PerspectivaProvider>
	)
}

const enlaceNav =
	"flex min-h-11 items-center rounded-control border-s-[3px] px-3 py-2 text-sm font-semibold no-underline hover:bg-panel hover:text-texto-inverso"
const estadoNav = (activo: boolean) =>
	`${enlaceNav} ${activo ? "border-accion bg-panel text-texto-inverso" : "border-transparent text-texto-inverso-suave"}`

function Navegacion({ cerrar }: { cerrar?: () => void }) {
	const { rol } = usePerspectiva()
	const proyectoActivo = Boolean(useMatch("/p/*"))
	const clienteProyectoActivo = Boolean(useMatch("/cliente/p/:pid"))

	return (
		<div className="grid gap-4 lateral:mt-6">
			<nav className="grid gap-1" aria-label="Navegación principal">
				{rol === "empresa" && (
					<>
						<NavLink
							to="/overview"
							className={({ isActive }) => estadoNav(isActive)}
							onClick={cerrar}
						>
							Overview
						</NavLink>
						<NavLink
							to="/proyectos"
							className={({ isActive }) =>
								estadoNav(isActive || proyectoActivo)
							}
							onClick={cerrar}
						>
							Proyectos
						</NavLink>
						<NavLink
							to="/tesoreria"
							className={({ isActive }) => estadoNav(isActive)}
							onClick={cerrar}
						>
							Tesorería
						</NavLink>
						<NavLink
							to="/squads"
							className={({ isActive }) => estadoNav(isActive)}
							onClick={cerrar}
						>
							Squads
						</NavLink>
						<NavLink
							to="/setup"
							className={({ isActive }) => estadoNav(isActive)}
							onClick={cerrar}
						>
							Nuevo proyecto
						</NavLink>
					</>
				)}

				{rol === "cliente" && (
					<>
						<NavLink
							to="/cliente"
							end
							className={({ isActive }) =>
								estadoNav(isActive || clienteProyectoActivo)
							}
							onClick={cerrar}
						>
							Resumen
						</NavLink>
						<NavLink
							to="/proyectos"
							className={({ isActive }) => estadoNav(isActive)}
							onClick={cerrar}
						>
							Proyectos
						</NavLink>
						<NavLink
							to="/cliente/depositos"
							className={({ isActive }) => estadoNav(isActive)}
							onClick={cerrar}
						>
							Mis depósitos
						</NavLink>
					</>
				)}

				{rol === "subcontratista" && (
					<>
						<NavLink
							to="/subcontratista"
							end
							className={({ isActive }) => estadoNav(isActive)}
							onClick={cerrar}
						>
							Resumen
						</NavLink>
						<NavLink
							to="/subcontratista/entregables"
							className={({ isActive }) => estadoNav(isActive)}
							onClick={cerrar}
						>
							Mis entregables
						</NavLink>
						<NavLink
							to="/subcontratista/cobros"
							className={({ isActive }) => estadoNav(isActive)}
							onClick={cerrar}
						>
							Mis cobros
						</NavLink>
					</>
				)}

				<div className="my-2 border-0 border-t border-solid border-panel" />

				<NavLink
					to="/configuracion"
					className={({ isActive }) => estadoNav(isActive)}
					onClick={cerrar}
				>
					Configuración
				</NavLink>

				<SwitchPerspectiva alCambiar={cerrar} />

				<div className="my-1 border-0 border-t border-solid border-panel" />

				<NavLink
					to="/debug"
					className={({ isActive }) => estadoNav(isActive)}
					onClick={cerrar}
				>
					Explorador de contratos
				</NavLink>
				<a
					className={estadoNav(false)}
					href={labPrefix()}
					target="_blank"
					rel="noreferrer"
					onClick={cerrar}
				>
					Stellar Lab ↗
				</a>
			</nav>
		</div>
	)
}

function Marca({ cerrar }: { cerrar?: () => void }) {
	return (
		<Link
			to="/"
			className="inline-flex items-center gap-2 font-marca text-xl font-medium text-texto-inverso no-underline lateral:mx-2"
			onClick={cerrar}
		>
			<span
				className="grid size-8 place-items-center rounded-control bg-accion text-accion-texto"
				aria-hidden="true"
			>
				A
			</span>
			Adenda
		</Link>
	)
}

function AppLayout() {
	const [menu, setMenu] = useState(false)
	const { rol } = usePerspectiva()
	const cerrar = () => setMenu(false)
	const rolInfo = ROLES_PERSPECTIVA[rol]

	return (
		<div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] bg-fondo font-app text-texto lateral:grid-cols-[248px_minmax(0,1fr)] [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-foco">
			<a
				className="sr-only z-[301] rounded-control bg-superficie px-4 py-2 text-texto focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
				href="#contenido"
			>
				Saltar al contenido
			</a>
			<aside className="sticky top-0 hidden h-dvh overflow-auto bg-navegacion px-3 py-6 lateral:block">
				<Marca />
				<Navegacion />
			</aside>
			<div className="flex min-w-0 flex-col">
				<header
					className="min-h-16 bg-superficie lateral:flex lateral:items-center lateral:justify-between lateral:gap-2 lateral:px-8 lateral:py-2"
					onKeyDown={(evento) => {
						if (evento.key === "Escape" && menu) {
							cerrar()
							evento.currentTarget
								.querySelector<HTMLButtonElement>(
									"[aria-controls='menu-adenda']",
								)
								?.focus()
						}
					}}
				>
					<span className="hidden text-sm font-semibold text-texto-secundario lateral:block">
						Espacio de trabajo · {rolInfo.etiqueta} ({rolInfo.descripcion})
					</span>
					<div className="flex min-h-16 items-center justify-between bg-navegacion px-4 py-2 lateral:hidden">
						<Marca cerrar={cerrar} />
						<button
							type="button"
							className="min-h-11 rounded-control border-panel bg-panel text-texto-inverso hover:bg-navegacion"
							aria-expanded={menu}
							aria-controls="menu-adenda"
							onClick={() => setMenu(!menu)}
						>
							Menú
						</button>
					</div>
					<div
						id="menu-adenda"
						className="bg-navegacion px-3 pb-3 lateral:hidden"
						hidden={!menu}
					>
						<Navegacion cerrar={cerrar} />
					</div>
					<div className="flex min-w-0 justify-end px-4 py-2 lateral:p-0 [&_.connect-account]:flex-wrap [&_[role=listbox]]:max-w-[calc(100vw-2rem)]">
						<ConnectAccount />
					</div>
				</header>
				<main
					id="contenido"
					className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 md:px-8 lateral:py-8"
					tabIndex={-1}
				>
					<Outlet />
				</main>
				{import.meta.env.DEV && (
					<footer className="p-4">
						<ActorSwitcher />
					</footer>
				)}
			</div>
		</div>
	)
}

export default App
