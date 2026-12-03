import { Link } from "react-router-dom"
import { SeccionesLanding } from "../features/publico/SeccionesLanding"
import { botonPrimario } from "../styles/controles"

export default function LandingPage({
	roomWorkflow = false,
}: {
	roomWorkflow?: boolean
}) {
	return (
		<div className="min-h-dvh bg-fondo-niebla font-app text-texto [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-foco">
			<header className="sticky top-0 z-30 border-0 border-b border-solid border-panel bg-navegacion text-texto-inverso">
				<div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
					<Link
						to="/"
						className="inline-flex items-center gap-2 font-marca text-lg font-medium text-texto-inverso no-underline"
					>
						<span
							className="grid size-8 place-items-center rounded-control bg-accion font-semibold text-accion-texto"
							aria-hidden="true"
						>
							A
						</span>
						Adenda
					</Link>

					<nav
						className="hidden items-center gap-6 text-sm text-texto-inverso-suave md:flex"
						aria-label="Secciones de la página"
					>
						<a
							href="#que-es"
							className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
						>
							Qué es
						</a>
						<a
							href="#como-funciona"
							className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
						>
							Cómo funciona
						</a>
						<a
							href="#roles"
							className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
						>
							Roles
						</a>
						<a
							href="#faq"
							className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
						>
							FAQ
						</a>
					</nav>

					<div className="flex flex-wrap items-center gap-2">
						<Link to="/auth" className={botonPrimario}>
							{roomWorkflow ? "Entrar a Adenda" : "Abrir demo"}
						</Link>
						<Link
							to="/registro"
							className="inline-flex min-h-11 items-center rounded-control border border-solid border-texto-inverso/20 bg-panel px-4 py-2 text-sm font-medium text-texto-inverso no-underline hover:border-accion/60"
						>
							Crear proyecto
						</Link>
					</div>
				</div>
			</header>

			<main>
				<section className="flex min-h-[calc(100dvh-69px)] flex-col justify-between bg-navegacion text-texto-inverso">
					<div className="mx-auto grid w-full max-w-[1200px] flex-1 grid-cols-1 content-center items-center gap-10 px-4 py-12 md:px-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:py-16">
						<div className="grid gap-6">
							<span className="w-fit font-etiqueta text-[11px] font-medium tracking-wider text-accion">
								● EN VIVO · STELLAR TESTNET
							</span>
							<div className="h-1 w-20 bg-accion" aria-hidden="true" />
							<h1 className="m-0 font-marca text-[clamp(2.5rem,1.5rem+3.8vw,4.75rem)] leading-[1.04] font-normal tracking-tight">
								Si tu nodo está en verde, tu plata existe.
							</h1>
							<p className="m-0 max-w-xl text-base leading-relaxed text-texto-inverso-suave">
								Adenda convierte cada cambio de alcance en una adenda firmada
								por 4 roles y ejecutada en 1 transacción atómica. Sin Excel, sin
								promesas sueltas.
							</p>
							<div className="flex flex-wrap items-center gap-5">
								<Link
									to={roomWorkflow ? "/proyectos" : "/overview"}
									className={botonPrimario}
								>
									{roomWorkflow ? "Mis proyectos →" : "Ver demo en vivo →"}
								</Link>
								<Link
									to="/registro"
									className="inline-flex min-h-11 items-center text-sm font-medium text-texto-inverso no-underline hover:text-accion"
								>
									Crear proyecto
								</Link>
							</div>
							<p className="m-0 font-etiqueta text-[11px] tracking-wider text-texto-inverso-suave">
								LECTURA PÚBLICA · 4 FIRMAS · 1 TX ATÓMICA
							</p>
						</div>

						<div className="grid gap-3">
							<div className="grid gap-4 border border-solid border-texto-inverso/10 bg-panel p-6">
								<div className="grid gap-1">
									<p className="m-0 font-etiqueta text-xs text-texto-inverso-suave">
										Adenda #1 · v1→v2
									</p>
									<p className="m-0 font-marca text-4xl font-normal text-texto-inverso">
										+$2,000
									</p>
								</div>

								<div className="grid gap-2">
									<span className="font-etiqueta text-[11px] text-accion">
										FIRMAS 4/4
									</span>
									<div className="h-1.5 overflow-hidden bg-navegacion">
										<div className="h-full w-full bg-accion" />
									</div>
									<div className="grid grid-cols-2 gap-2 font-etiqueta text-xs font-medium text-accion-texto">
										<span className="bg-accion px-2.5 py-1.5">✓ Cliente</span>
										<span className="bg-rosa px-2.5 py-1.5">✓ Diseño</span>
										<span className="bg-aqua px-2.5 py-1.5">✓ Datos</span>
										<span className="bg-uva px-2.5 py-1.5">✓ Auditoría</span>
									</div>
								</div>

								<div className="grid gap-2">
									<span className="font-etiqueta text-[11px] text-accion">
										FONDEO $2,000/$2,000
									</span>
									<div className="h-1.5 overflow-hidden bg-navegacion">
										<div className="h-full w-full bg-accion" />
									</div>
									<div className="bg-accion px-3 py-2.5 text-center font-etiqueta text-xs font-medium text-accion-texto">
										✓ ACTIVA · v2
									</div>
								</div>
							</div>

							<div className="grid grid-cols-2 gap-3">
								<div className="grid gap-2 border border-solid border-texto-inverso/10 bg-panel px-4 py-3">
									<div className="flex items-center gap-1.5" aria-hidden="true">
										<span className="size-2.5 rounded-full bg-verde-ir" />
										<span className="size-2.5 rounded-full bg-amarillo-espera" />
										<span className="size-2.5 rounded-full bg-rojo-alto" />
									</div>
									<span className="font-etiqueta text-[11px] text-texto-inverso">
										5 SEGUNDOS
									</span>
								</div>
								<div className="grid gap-2 border border-solid border-texto-inverso/10 bg-panel px-4 py-3">
									<span className="size-3 bg-sol" aria-hidden="true" />
									<span className="font-etiqueta text-[11px] text-texto-inverso">
										3 PAGOS · 1 TX
									</span>
								</div>
							</div>
						</div>
					</div>

					<div className="border-0 border-t border-solid border-panel bg-accion px-4 py-3 text-center font-etiqueta text-[11px] font-medium tracking-wider text-accion-texto uppercase">
						Firmas + fondeo = versión activa · O entra todo o no entra nada
					</div>
				</section>

				<SeccionesLanding roomWorkflow={roomWorkflow} />
			</main>

			<footer className="border-0 border-t border-solid border-panel bg-navegacion text-texto-inverso">
				<div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-8 px-4 py-12 text-sm md:grid-cols-4 md:px-8">
					<div className="grid content-between gap-4">
						<Link
							to="/"
							className="inline-flex items-center gap-2 font-marca text-lg font-medium text-texto-inverso no-underline"
						>
							<span
								className="grid size-8 place-items-center bg-accion font-semibold text-accion-texto"
								aria-hidden="true"
							>
								A
							</span>
							Adenda
						</Link>
						<span className="font-etiqueta text-[10px] tracking-wider text-accion">
							ADENDA · STELLAR / SOROBAN · TESTNET
						</span>
					</div>

					<div className="grid gap-1.5">
						<span className="font-etiqueta text-[11px] text-accion">
							Producto
						</span>
						{roomWorkflow ? (
							<>
								<Link
									to="/proyectos"
									className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
								>
									Mis proyectos
								</Link>
								<Link
									to="/auth"
									className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
								>
									Entrar
								</Link>
							</>
						) : (
							<>
								<Link
									to="/overview"
									className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
								>
									Demo en vivo
								</Link>
								<Link
									to="/proyectos"
									className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
								>
									Tablero
								</Link>
								<Link
									to="/tesoreria"
									className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
								>
									Pagos
								</Link>
							</>
						)}
					</div>

					<div className="grid gap-1.5">
						<span className="font-etiqueta text-[11px] text-accion">Red</span>
						<span className="text-texto-inverso-suave">Stellar</span>
						<span className="text-texto-inverso-suave">Soroban</span>
						<span className="text-texto-inverso-suave">Testnet</span>
						<span className="text-texto-inverso-suave">Bell</span>
					</div>

					<div className="grid gap-1.5">
						<span className="font-etiqueta text-[11px] text-accion">
							{roomWorkflow ? "Información" : "Código"}
						</span>
						{roomWorkflow ? (
							<>
								<a
									href="#como-funciona"
									className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
								>
									Cómo funciona
								</a>
								<a
									href="#faq"
									className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
								>
									Preguntas frecuentes
								</a>
							</>
						) : (
							<>
								<Link
									to="/debug"
									className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
								>
									Contratos
								</Link>
								<Link
									to="/auth"
									className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
								>
									Acceso
								</Link>
								<span className="text-texto-inverso-suave">Auditoría</span>
							</>
						)}
					</div>
				</div>
			</footer>
		</div>
	)
}
