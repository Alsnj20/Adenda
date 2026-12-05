import { Link } from "react-router-dom"
import { LogoAdenda } from "../components/LogoAdenda"
import { HeroAdendaInteractiva } from "../features/publico/HeroAdendaInteractiva"
import { SeccionesLanding } from "../features/publico/SeccionesLanding"
import { TextoAnimado } from "../features/publico/TextoAnimado"
import { botonPrimario } from "../styles/controles"

export default function LandingPage({
	roomWorkflow = false,
}: {
	roomWorkflow?: boolean
}) {
	return (
		<div className="min-h-dvh bg-fondo-niebla font-app text-texto [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-foco">
			<header className="sticky top-0 z-30 border-0 border-b border-solid border-panel bg-navegacion/95 text-texto-inverso backdrop-blur-sm">
				<div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
					<Link
						to="/"
						className="inline-flex items-center gap-2 font-marca text-lg font-medium text-texto-inverso no-underline"
					>
						<LogoAdenda />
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
						<Link
							to="/auth"
							className={`${botonPrimario} transition-transform duration-150 hover:-translate-y-0.5`}
						>
							{roomWorkflow ? "Entrar a Adenda" : "Quiero cobrar"}
						</Link>
						{!roomWorkflow && (
							<Link
								to="/registro"
								className="inline-flex min-h-10 items-center rounded-control border border-solid border-texto-inverso/20 bg-panel px-4 py-2 text-sm font-normal text-texto-inverso no-underline transition-colors hover:border-accion/60"
							>
								Quiero contratar
							</Link>
						)}
					</div>
				</div>
				<div
					aria-hidden="true"
					className="adenda-scroll-progreso h-0.5 w-full bg-accion"
				/>
			</header>

			<main>
				<section className="adenda-grid-sutil flex min-h-[calc(100dvh-69px)] flex-col justify-between bg-navegacion text-texto-inverso">
					<div className="mx-auto grid w-full max-w-[1200px] flex-1 grid-cols-1 content-center items-center gap-10 px-4 py-12 md:px-8 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:gap-14 lg:py-16">
						<div className="grid gap-6">
							<span className="adenda-entrar inline-flex w-fit items-center gap-2 border border-solid border-accion/30 bg-accion/10 px-3 py-1 font-etiqueta text-[11px] font-semibold tracking-wider text-accion">
								<span
									aria-hidden="true"
									className="adenda-pulso-vivo size-2 rounded-full bg-accion"
								/>
								¿QUIERES CONTRATAR O SER SUBCONTRATADO?
							</span>
							<h1
								aria-label="El cambio se pierde en el chat. Tu plata, asegurada."
								className="m-0 font-marca text-[clamp(2.5rem,1.5rem+3.8vw,4.75rem)] leading-[1.04] font-bold tracking-tight"
							>
								<TextoAnimado
									texto="El cambio se pierde"
									pasoMs={20}
									inicioMs={40}
								/>{" "}
								<span className="text-accion">
									<TextoAnimado
										texto="en el chat."
										pasoMs={20}
										inicioMs={360}
									/>
								</span>
								<TextoAnimado
									texto="Tu plata, asegurada."
									pasoMs={20}
									inicioMs={520}
								/>
							</h1>
							<p className="adenda-entrar-2 m-0 max-w-xl text-base leading-relaxed text-texto-inverso-suave sm:text-lg">
								Adenda asegura los fondos en la bóveda Bell antes de empezar y
								<strong className="font-semibold text-texto-inverso">
									{" "}
									libera tu pago con release_batch al aprobar cada entregable{" "}
								</strong>
								— la plata llega rápido, con seguro de cobro incluido.
							</p>
							<div className="adenda-entrar-2 flex flex-wrap items-center gap-3.5 pt-1">
								<Link
									to="/registro"
									className={`${botonPrimario} min-h-13 px-8 py-3.5 text-base font-semibold transition-transform duration-150 hover:-translate-y-0.5`}
								>
									{roomWorkflow ? "Entrar a Adenda →" : "Quiero contratar →"}
								</Link>
								{roomWorkflow ? (
									<a
										href="#como-funciona"
										className="inline-flex min-h-13 items-center border border-solid border-texto-inverso/20 bg-panel/80 px-6 py-3.5 text-sm font-semibold text-texto-inverso no-underline transition-colors hover:border-accion/60 hover:text-accion"
									>
										Quiero cobrar como proveedor →
									</a>
								) : (
									<Link
										to="/overview"
										className="inline-flex min-h-13 items-center border border-solid border-texto-inverso/20 bg-panel/80 px-6 py-3.5 text-sm font-semibold text-texto-inverso no-underline transition-colors hover:border-accion/60 hover:text-accion"
									>
										Quiero cobrar como proveedor →
									</Link>
								)}
							</div>
						</div>

						<HeroAdendaInteractiva />
					</div>

					<div className="border-0 border-t border-solid border-panel bg-accion px-4 py-3 text-accion-texto md:px-8">
						<div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 font-etiqueta text-[11px] font-semibold tracking-wider uppercase">
							<span>
								<strong className="font-bold">
									Contrata → Asegura fondos → Cobra rápido
								</strong>{" "}
								· Seguro de cobro incluido · O entra todo o no entra nada
							</span>
							<a
								href="#que-es"
								className="inline-flex items-center gap-1.5 text-accion-texto no-underline transition-transform hover:translate-y-0.5"
							>
								<span>Recorrer historia</span>
								<span aria-hidden="true">↓</span>
							</a>
						</div>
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
							<LogoAdenda />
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
							<Link
								to="/auth"
								className="text-texto-inverso-suave no-underline hover:text-texto-inverso"
							>
								Entrar
							</Link>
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
