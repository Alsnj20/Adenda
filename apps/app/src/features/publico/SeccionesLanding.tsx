import { CapacidadesVerticales } from "./CapacidadesVerticales"
import { CtaFinalLanding } from "./CtaFinalLanding"
import { PREGUNTAS } from "./datosLanding"
import { QueEsAdendaScroll } from "./QueEsAdendaScroll"
import { RolesScroll } from "./RolesScroll"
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

			<RolesScroll />

			<section
				id="faq"
				className="flex min-h-[calc(100dvh-69px)] scroll-mt-16 flex-col justify-center bg-superficie-menta"
				aria-labelledby="titulo-faq"
			>
				<div className="mx-auto grid w-full max-w-[1200px] gap-10 px-4 py-16 md:px-8">
					<div className="grid justify-items-center gap-2 text-center">
						<span className="font-etiqueta text-xs tracking-wider text-texto-secundario uppercase">
							{/* Preguntas */}
						</span>
						<h2
							id="titulo-faq"
							className="m-0 font-marca text-[clamp(2rem,1.2rem+2.5vw,3rem)] leading-[1.1] font-semibold"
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
								<summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-marca text-base font-semibold text-texto [&::-webkit-details-marker]:hidden">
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

					<CtaFinalLanding roomWorkflow={roomWorkflow} />
				</div>
			</section>
		</>
	)
}
