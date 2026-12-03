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

const enlaceNav =
	"flex min-h-11 items-center rounded-control border-s-[3px] px-3 py-2 text-sm font-semibold no-underline hover:bg-panel hover:text-texto-inverso"
const estadoNav = (activo: boolean) =>
	`${enlaceNav} ${activo ? "border-accion bg-panel text-texto-inverso" : "border-transparent text-texto-inverso-suave"}`

function Navegacion({ cerrar }: { cerrar?: () => void }) {
	const proyectoActivo = Boolean(useMatch("/p/*"))
	return (
		<nav className="grid gap-1 lateral:mt-8" aria-label="Navegación principal">
			<NavLink
				to="/"
				end
				className={({ isActive }) => estadoNav(isActive || proyectoActivo)}
				onClick={cerrar}
			>
				Proyectos
			</NavLink>
			<NavLink
				to="/setup"
				className={({ isActive }) => estadoNav(isActive)}
				onClick={cerrar}
			>
				Nuevo proyecto
			</NavLink>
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
	)
}

function Marca({ cerrar }: { cerrar?: () => void }) {
	return (
		<Link
			to="/"
			className="inline-flex items-center gap-2 font-marca text-xl font-extrabold text-texto-inverso no-underline lateral:mx-3"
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
	const cerrar = () => setMenu(false)
	return (
		<div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] bg-fondo font-app text-texto lateral:grid-cols-[236px_minmax(0,1fr)] [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-foco">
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
						Espacio de trabajo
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
