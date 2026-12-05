import { useEffect, useRef, useState } from "react"
import { AdendaEnNumeros } from "./AdendaEnNumeros"
import { PASOS_HISTORIA } from "./datosPasos"
import { RemateCicloScroll } from "./RemateCicloScroll"
import { TarjetaPaso } from "./TarjetaPaso"

export function ScrollytellingPasos() {
	const [pasoActivo, setPasoActivo] = useState(0)
	const bloqueoHastaRef = useRef(0)
	const pasosRefs = useRef<Array<HTMLElement | null>>([])

	useEffect(() => {
		if (typeof IntersectionObserver === "undefined") return
		const liberarBloqueo = () => {
			bloqueoHastaRef.current = 0
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (performance.now() < bloqueoHastaRef.current) return
				for (const entry of entries) {
					if (entry.isIntersecting) {
						const idx = Number(entry.target.getAttribute("data-paso-idx"))
						if (Number.isInteger(idx)) setPasoActivo(idx)
					}
				}
			},
			{ rootMargin: "-40% 0px -40% 0px", threshold: 0 },
		)
		for (const el of pasosRefs.current) {
			if (el) observer.observe(el)
		}
		window.addEventListener("wheel", liberarBloqueo, { passive: true })
		window.addEventListener("touchstart", liberarBloqueo, { passive: true })
		return () => {
			observer.disconnect()
			window.removeEventListener("wheel", liberarBloqueo)
			window.removeEventListener("touchstart", liberarBloqueo)
		}
	}, [])

	const irAPaso = (idx: number) => {
		if (idx < 0 || idx >= PASOS_HISTORIA.length) return
		setPasoActivo(idx)
		bloqueoHastaRef.current = performance.now() + 750
		requestAnimationFrame(() => {
			pasosRefs.current[idx]?.scrollIntoView({
				behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
					? "instant"
					: "smooth",
				block: "center",
			})
		})
	}

	const actual = PASOS_HISTORIA[pasoActivo] ?? PASOS_HISTORIA[0]

	return (
		<section
			id="como-funciona"
			className="adenda-grid-sutil scroll-mt-16 bg-navegacion text-texto-inverso"
			aria-labelledby="titulo-como-funciona"
		>
			<div className="mx-auto grid w-full max-w-[1200px] gap-12 px-4 pt-20 pb-8 md:px-8 lg:pt-24">
				<div className="flex flex-wrap items-start justify-between gap-4">
					<div className="grid gap-3">
						<span className="w-fit bg-accion px-3 py-1 font-etiqueta text-[11px] tracking-wider text-accion-texto uppercase">
							Cómo funciona
						</span>
						<h2
							id="titulo-como-funciona"
							className="m-0 font-marca text-[clamp(2rem,1.2rem+2.5vw,3.15rem)] leading-[1.08] font-semibold text-texto-inverso"
						>
							Contrata → Asegura fondos → Cobra rápido
						</h2>
						<p className="m-0 max-w-xl text-sm text-texto-inverso-suave">
							Desliza con calma para recorrer el ciclo completo de un acuerdo en
							Adenda.
						</p>
					</div>
					<span
						className="font-marca text-[5rem] leading-none font-normal text-texto-inverso/10 select-none"
						aria-hidden="true"
					>
						02
					</span>
				</div>

				<div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
					<ol className="m-0 grid list-none gap-6 p-0 lg:py-[12vh]">
						{PASOS_HISTORIA.map((paso, idx) => {
							const activo = pasoActivo === idx
							return (
								<li
									key={paso.numero}
									data-paso-idx={idx}
									ref={(el) => {
										pasosRefs.current[idx] = el
									}}
									className="grid min-h-[32svh] content-center gap-4 lg:flex lg:min-h-[65vh] lg:items-center"
								>
									<button
										type="button"
										onClick={() => irAPaso(idx)}
										className={`grid w-full cursor-pointer gap-3 border-0 border-s-2 border-solid bg-transparent py-4 ps-5 text-left transition-[opacity,border-color] duration-250 motion-reduce:transition-none lg:py-5 ${
											activo
												? `${paso.colorBorde} opacity-100`
												: "border-texto-inverso/15 opacity-65 hover:opacity-100"
										}`}
									>
										<div className="flex items-center gap-3.5">
											<span
												className={`grid size-9 shrink-0 place-items-center font-etiqueta text-xs font-semibold transition-colors duration-300 ${
													activo
														? paso.colorBadge
														: "bg-panel text-texto-inverso-suave"
												}`}
											>
												{paso.numero}
											</span>
											<h3 className="m-0 font-marca text-2xl font-semibold text-texto-inverso sm:text-[1.75rem]">
												{paso.titulo}
											</h3>
										</div>

										<p className="m-0 ps-12 text-sm text-texto-inverso sm:text-base">
											{paso.detalle}
										</p>

										<div
											className={`overflow-hidden ps-12 transition-all duration-300 ${
												activo
													? "max-h-44 translate-y-0 opacity-100"
													: "max-h-0 -translate-y-1 opacity-0"
											}`}
										>
											<p className="m-0 pt-1.5 text-sm leading-relaxed text-texto-inverso-suave sm:text-[0.95rem]">
												{paso.narrativa}
											</p>
										</div>
									</button>

									{activo && (
										<div className="lg:hidden">
											<TarjetaPaso
												actual={paso}
												pasoActivo={idx}
												onSeleccionarPaso={irAPaso}
												compacta
											/>
										</div>
									)}
								</li>
							)
						})}
					</ol>

					<div className="hidden lg:sticky lg:top-16 lg:flex lg:min-h-[calc(100vh-4rem)] lg:items-center">
						<TarjetaPaso
							actual={actual}
							pasoActivo={pasoActivo}
							onSeleccionarPaso={irAPaso}
						/>
					</div>
				</div>

				<RemateCicloScroll />

				<AdendaEnNumeros />
			</div>
		</section>
	)
}
