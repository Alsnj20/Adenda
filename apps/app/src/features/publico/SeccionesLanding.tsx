import { Link } from "react-router-dom"
import { BloqueRevelar } from "./BloqueRevelar"
import { CapacidadesVerticales } from "./CapacidadesVerticales"
import { PREGUNTAS, ROLES } from "./datosLanding"
import { QueEsAdendaScroll } from "./QueEsAdendaScroll"
import { ScrollytellingPasos } from "./ScrollytellingPasos"

export function SeccionesLanding({
	roomWorkflow = false,
}: {
	roomWorkflow?: boolean
}) {
	return (
		<>
			<QueEsAdendaScroll roomWorkflow={roomWorkflow} />

			<ScrollytellingPasos />

			<CapacidadesVerticales />

			<section
				id="roles"
				className="flex min-h-[calc(100dvh-69px)] scroll-mt-16 flex-col justify-center bg-superficie-menta"
				aria-labelledby="titulo-roles"
			>
				<BloqueRevelar className="mx-auto grid w-full max-w-[1200px] gap-10 px-4 py-16 md:px-8">
					<div className="flex flex-wrap items-end justify-between gap-4">
						<div className="grid gap-3">
							<span className="w-fit bg-rosa px-3 py-1 font-etiqueta text-[11px] tracking-wider text-accion-texto uppercase">
								Quién eres
							</span>
							<h2
								id="titulo-roles"
								className="m-0 font-marca text-[clamp(2rem,1.2rem+2.5vw,3rem)] leading-[1.1] font-normal"
							>
								Cada rol ve lo suyo
							</h2>
						</div>
						<div className="grid justify-items-end gap-1">
							<span
								className="font-marca text-[5rem] leading-none font-normal text-texto/8 select-none"
								aria-hidden="true"
							>
								04
							</span>
							<span className="text-sm text-texto-secundario">
								Permisos según quién seas.
							</span>
						</div>
					</div>

					<div className="grid divide-y divide-borde">
						{ROLES.map((rol) => (
							<article
								key={rol.numero}
								className="grid grid-cols-1 items-center gap-6 px-2 py-8 transition-colors duration-200 hover:bg-superficie/60 md:grid-cols-[260px_repeat(3,minmax(0,1fr))]"
							>
								<div className="flex items-center gap-5">
									<span className="font-marca text-4xl font-normal text-texto">
										{rol.numero}
									</span>
									<div className="grid gap-2">
										<span
											className={`w-fit px-2.5 py-1 font-etiqueta text-[11px] uppercase ${rol.colorEtiqueta}`}
										>
											{rol.etiqueta}
										</span>
										<h3 className="m-0 font-marca text-2xl font-normal text-texto">
											{rol.titulo}
										</h3>
									</div>
								</div>

								{rol.columnas.map((col) => (
									<div key={col.clave} className="grid gap-1">
										<span className="font-etiqueta text-[11px] tracking-wider text-texto uppercase">
											{col.clave}
										</span>
										<span className="text-sm text-texto-secundario">
											{col.valor}
										</span>
									</div>
								))}
							</article>
						))}
					</div>
				</BloqueRevelar>
			</section>

			<section
				id="faq"
				className="flex min-h-[calc(100dvh-69px)] scroll-mt-16 flex-col justify-center bg-superficie-menta"
				aria-labelledby="titulo-faq"
			>
				<BloqueRevelar className="mx-auto grid w-full max-w-[1200px] gap-10 px-4 py-16 md:px-8">
					<div className="grid justify-items-center gap-2 text-center">
						<span className="font-etiqueta text-xs tracking-wider text-texto-secundario uppercase">
							// Preguntas
						</span>
						<h2
							id="titulo-faq"
							className="m-0 font-marca text-[clamp(2rem,1.2rem+2.5vw,3rem)] leading-[1.1] font-normal"
						>
							Preguntas que sí importan
						</h2>
					</div>

					<div className="mx-auto grid w-full max-w-3xl divide-y divide-borde">
						{PREGUNTAS.map((item, idx) => (
							<details
								key={item.pregunta}
								open={idx === 0}
								className="group py-4 transition-colors"
							>
								<summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-marca text-base font-normal text-texto [&::-webkit-details-marker]:hidden">
									<span>{item.pregunta}</span>
									<span
										aria-hidden="true"
										className="font-etiqueta text-sm text-texto-secundario transition-transform duration-200 group-open:rotate-45"
									>
										+
									</span>
								</summary>
								<p className="mt-2.5 mb-0 text-sm leading-relaxed text-texto-secundario">
									{item.respuesta}
								</p>
							</details>
						))}
					</div>

					<div className="mt-4 grid justify-items-center gap-4 bg-accion px-6 py-14 text-center text-accion-texto">
						<h3 className="m-0 font-marca text-[clamp(1.75rem,3.5vw,2.75rem)] font-normal">
							Mira el dinero antes de mover un dedo.
						</h3>
						<Link
							to={roomWorkflow ? "/proyectos" : "/overview"}
							className="inline-flex min-h-11 items-center justify-center bg-navegacion px-6 py-2.5 text-sm font-normal text-texto-inverso no-underline transition-transform duration-150 hover:-translate-y-0.5 hover:bg-panel"
						>
							{roomWorkflow ? "Entrar a Adenda" : "Abrir demo"}
						</Link>
						<span className="font-etiqueta text-[11px] tracking-wider uppercase">
							Sin wallet para mirar
						</span>
					</div>
				</BloqueRevelar>
			</section>
		</>
	)
}
