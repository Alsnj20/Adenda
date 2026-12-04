import { labPrefix } from "@stellar-scaffold/app-lib"
import { NavLink, Outlet, Route, Routes, useMatch } from "react-router-dom"
import { ActorSwitcher } from "./components/ActorSwitcher"
import ConnectAccount from "./components/ConnectAccount"
import { estadoNav, MarcoAdenda } from "./components/MarcoAdenda"
import { ROLES_PERSPECTIVA } from "./features/perspectiva/modelo"
import { SwitchPerspectiva } from "./features/perspectiva/SwitchPerspectiva"
import {
	PerspectivaProvider,
	usePerspectiva,
} from "./features/perspectiva/usePerspectiva"
import { RoomApp } from "./features/rooms/RoomApp"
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

function AppLayout() {
	const { rol } = usePerspectiva()
	const rolInfo = ROLES_PERSPECTIVA[rol]
	return (
		<MarcoAdenda
			titulo={`Espacio de trabajo · ${rolInfo.etiqueta} (${rolInfo.descripcion})`}
			navegacion={(cerrar) => <Navegacion cerrar={cerrar} />}
			cuenta={<ConnectAccount />}
			pie={import.meta.env.DEV ? <ActorSwitcher /> : undefined}
		>
			<Outlet />
		</MarcoAdenda>
	)
}

export default App
