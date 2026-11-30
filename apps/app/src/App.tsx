import { labPrefix } from "@stellar-scaffold/app-lib"
import { Link, NavLink, Outlet, Route, Routes } from "react-router-dom"
import styles from "./App.module.css"
import { ActorSwitcher } from "./components/ActorSwitcher"
import ConnectAccount from "./components/ConnectAccount"
import { AmendmentPage } from "./pages/AmendmentPage"
import Debug from "./pages/Debug"
import Home from "./pages/Home"
import ProjectPage from "./pages/ProjectPage"
import SetupPage from "./pages/SetupPage"

function App() {
	return (
		<Routes>
			<Route element={<AppLayout />}>
				<Route path="/" element={<Home />} />
				<Route path="/setup" element={<SetupPage />} />
				<Route path="/p/:pid" element={<ProjectPage />} />
				<Route path="/p/:pid/a/:aid" element={<AmendmentPage />} />
				<Route path="/debug" element={<Debug />} />
				<Route path="/debug/:contractName" element={<Debug />} />
			</Route>
		</Routes>
	)
}

const AppLayout = () => (
	<div className={styles.AppLayout}>
		<header className={styles.header}>
			<Link to="/" className={styles.brand}>
				<span className={styles.logo}>Adenda</span>
				<span className={styles.protocolBadge}>Bell · Protocol 30</span>
			</Link>

			<nav className={styles.headerNav} aria-label="Navegación principal">
				<NavLink
					to="/"
					end
					className={({ isActive }) => (isActive ? styles.active : "")}
				>
					Inicio
				</NavLink>
				<NavLink
					to="/setup"
					className={({ isActive }) => (isActive ? styles.active : "")}
				>
					Nuevo proyecto
				</NavLink>
				<NavLink
					to="/debug"
					className={({ isActive }) => (isActive ? styles.active : "")}
				>
					Contract Explorer
				</NavLink>
				<a href={labPrefix()} target="_blank" rel="noreferrer">
					Stellar Lab ↗
				</a>
			</nav>

			<ConnectAccount />
		</header>

		<main className={styles.main}>
			<Outlet />
		</main>

		<footer className={styles.footer}>
			<div className={styles.footerInner}>
				{import.meta.env.DEV && <ActorSwitcher />}
				<div className={styles.footerNav}>
					<span>
						Adenda · Enmiendas multiparte versionadas con custodia Bell (CAP-84
						W…)
					</span>
					<div className={styles.footerLinks}>
						<Link to="/setup">Crear proyecto</Link>
						<Link to="/debug">Contract Explorer</Link>
						<a href={labPrefix()} target="_blank" rel="noreferrer">
							Transaction Explorer
						</a>
					</div>
				</div>
			</div>
		</footer>
	</div>
)

export default App
