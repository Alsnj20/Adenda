import { useEffect, useRef, useState } from "react"
import { BloqueRevelar } from "./BloqueRevelar"
import { CAPACIDADES } from "./datosLanding"

export function CapacidadesVerticales() {
	const grillaRef = useRef<HTMLDivElement>(null)
	const [activoScroll, setActivoScroll] = useState(0)
	const [hoverIdx, setHoverIdx] = useState<number | null>(null)

	useEffect(() => {
		if (
			typeof window === "undefined" ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches
		) {
			return
		}
		const grilla = grillaRef.current
		if (!grilla) return

		let frameId = 0

		const actualizar = () => {
			frameId = 0
			const rect = grilla.getBoundingClientRect()
			const vh = window.innerHeight || 1
			const inicio = vh * 0.68
			const recorrido = Math.max(1, inicio + rect.height * 0.35)
			const progreso = Math.min(1, Math.max(0, (inicio - rect.top) / recorrido))
			const siguiente = Math.min(
				CAPACIDADES.length - 1,
				Math.floor(progreso * CAPACIDADES.length),
			)
			setActivoScroll((prev) => (prev === siguiente ? prev : siguiente))
		}

		const alScroll = () => {
			if (!frameId) frameId = requestAnimationFrame(actualizar)
		}

		frameId = requestAnimationFrame(actualizar)
		window.addEventListener("scroll", alScroll, { passive: true })
		window.addEventListener("resize", alScroll, { passive: true })
		return () => {
			if (frameId) cancelAnimationFrame(frameId)
			window.removeEventListener("scroll", alScroll)
			window.removeEventListener("resize", alScroll)
		}
	}, [])

	const activo = hoverIdx ?? activoScroll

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

				<div
					ref={grillaRef}
					className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
					onMouseLeave={() => setHoverIdx(null)}
				>
					{CAPACIDADES.map((cap, idx) => {
						const iluminada = activo === idx
						return (
							<BloqueRevelar key={cap.codigo} retrasoMs={idx * 60}>
								<article
									onMouseEnter={() => setHoverIdx(idx)}
									onClick={() => setActivoScroll(idx)}
									className={`flex h-full cursor-pointer flex-col justify-between gap-6 border-0 border-t-4 border-solid p-6 transition-all duration-300 sm:p-7 ${
										iluminada
											? `${cap.activoClase} -translate-y-1 shadow-[0_12px_28px_rgba(11,13,11,0.06)]`
											: "border-t-borde bg-superficie"
									}`}
								>
									<div className="flex items-center justify-between gap-3">
										<span className="font-etiqueta text-xs text-texto-secundario">
											{cap.codigo}
										</span>
										<span
											className={`size-2.5 shrink-0 transition-transform duration-300 ${cap.punto} ${
												iluminada ? "scale-125" : "opacity-65"
											}`}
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
										className={`w-fit px-2.5 py-1 font-etiqueta text-[10px] tracking-wider uppercase transition-opacity duration-300 ${cap.badge} ${
											iluminada ? "opacity-100" : "opacity-75"
										}`}
									>
										{cap.etiqueta}
									</span>
								</article>
							</BloqueRevelar>
						)
					})}
				</div>
			</div>
		</section>
	)
}
