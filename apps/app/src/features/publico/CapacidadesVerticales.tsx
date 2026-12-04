import { BloqueRevelar } from "./BloqueRevelar"
import { CAPACIDADES } from "./datosLanding"

export function CapacidadesVerticales() {
	return (
		<section
			className="flex min-h-[calc(100dvh-69px)] flex-col justify-center bg-fondo-niebla"
			aria-labelledby="titulo-capacidades"
		>
			<div className="mx-auto grid w-full max-w-[1200px] gap-10 px-4 py-16 md:px-8">
				<BloqueRevelar className="flex flex-wrap items-start justify-between gap-4">
					<div className="grid gap-3">
						<span className="w-fit bg-uva px-3 py-1 font-etiqueta text-[11px] tracking-wider text-accion-texto uppercase">
							Lo que hace
						</span>
						<h2
							id="titulo-capacidades"
							className="m-0 font-marca text-[clamp(2rem,1.2rem+2.5vw,3rem)] leading-[1.1] font-normal text-texto"
						>
							Todo lo que un acuerdo necesita, en un solo lugar
						</h2>
					</div>
					<span
						className="font-marca text-[5rem] leading-none font-normal text-texto/8 select-none"
						aria-hidden="true"
					>
						03
					</span>
				</BloqueRevelar>

				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{CAPACIDADES.map((cap, idx) => (
						<BloqueRevelar key={cap.codigo} retrasoMs={idx * 70}>
							<article
								className={`group flex h-full flex-col justify-between gap-6 border-0 border-t-4 border-solid border-t-borde bg-superficie p-6 transition-all duration-300 hover:-translate-y-0.5 sm:p-7 ${cap.hoverClase}`}
							>
								<div className="flex items-center justify-between gap-3">
									<span className="font-etiqueta text-xs text-texto-secundario">
										{cap.codigo}
									</span>
									<span
										className={`size-2.5 shrink-0 transition-transform duration-300 group-hover:scale-125 ${cap.punto}`}
										aria-hidden="true"
									/>
								</div>

								<div className="grid gap-2">
									<h3 className="m-0 font-marca text-xl font-normal text-texto">
										{cap.titulo}
									</h3>
									<p className="m-0 text-sm leading-relaxed text-texto-secundario">
										{cap.detalle}
									</p>
								</div>

								<span
									className={`w-fit px-2.5 py-1 font-etiqueta text-[10px] tracking-wider uppercase transition-opacity duration-300 opacity-85 group-hover:opacity-100 ${cap.badge}`}
								>
									{cap.etiqueta}
								</span>
							</article>
						</BloqueRevelar>
					))}
				</div>
			</div>
		</section>
	)
}
