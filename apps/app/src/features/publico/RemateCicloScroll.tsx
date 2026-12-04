import { useEffect, useRef, useState } from "react"
import { SEGMENTOS_REMATE, TOTAL_LETRAS_REMATE } from "./datosPasos"

export function RemateCicloScroll() {
	const contenedorRef = useRef<HTMLDivElement>(null)
	const [progreso, setProgreso] = useState(() => {
		if (typeof window === "undefined") return 1
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0
	})

	useEffect(() => {
		if (
			typeof window === "undefined" ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches
		) {
			return
		}
		const contenedor = contenedorRef.current
		if (!contenedor) return

		let frameId = 0
		let ultimo = -1

		const actualizar = () => {
			frameId = 0
			const rect = contenedor.getBoundingClientRect()
			const vh = window.innerHeight || 1
			const inicio = vh * 0.25
			const recorrido = Math.max(1, contenedor.offsetHeight - vh + inicio)
			const acotado = Math.min(1, Math.max(0, (inicio - rect.top) / recorrido))
			const redondeado = Math.round(acotado * 100) / 100
			if (redondeado !== ultimo) {
				ultimo = redondeado
				setProgreso(redondeado)
			}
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

	const letrasVisibles = Math.round(
		Math.min(1, progreso / 0.78) * TOTAL_LETRAS_REMATE,
	)
	const narrativaLista = progreso >= 0.72

	let indiceLetraGlobal = 0

	return (
		<div
			ref={contenedorRef}
			className="relative min-h-[135svh] border-0 border-t border-solid border-texto-inverso/12 sm:min-h-[150vh]"
		>
			<div className="sticky top-14 flex min-h-[calc(100svh-3.5rem)] flex-col items-center justify-center gap-6 px-2 py-12 text-center sm:top-16 sm:min-h-[calc(100svh-4rem)]">
				<span className="font-etiqueta text-[11px] tracking-[0.18em] text-texto-inverso-suave uppercase">
					El ciclo completo
				</span>

				<p className="m-0 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 font-marca text-[clamp(1.75rem,4.2vw,3.85rem)] leading-[1.1] font-normal tracking-tight">
					<span className="sr-only">CONECTA → FONDEA → FIRMA → COBRA</span>
					{SEGMENTOS_REMATE.map((seg, sIdx) => (
						<span
							key={`${seg.texto}-${sIdx}`}
							aria-hidden="true"
							className={`inline-flex ${seg.clase}`}
						>
							{Array.from(seg.texto).map((char, cIdx) => {
								const pos = indiceLetraGlobal++
								const visible = pos < letrasVisibles
								return (
									<span
										key={`${sIdx}-${cIdx}`}
										className={`inline-block transition-all duration-200 ${
											visible
												? "translate-y-0 opacity-100"
												: "translate-y-3 opacity-15"
										}`}
									>
										{char}
									</span>
								)
							})}
						</span>
					))}
				</p>

				<div
					className={`grid justify-items-center gap-5 transition-all duration-500 ${
						narrativaLista
							? "translate-y-0 opacity-100"
							: "translate-y-4 opacity-0"
					}`}
				>
					<p className="m-0 max-w-xl text-base leading-relaxed text-texto-inverso-suave sm:text-lg">
						Cuatro pasos y una sola verdad verificable en Stellar: cuando cada
						parte firma su alcance, el dinero ya tiene destino.
					</p>
					<div className="flex items-center gap-2" aria-hidden="true">
						<span className="h-1.5 w-10 bg-accion" />
						<span className="h-1.5 w-10 bg-aqua" />
						<span className="h-1.5 w-10 bg-rosa" />
						<span className="h-1.5 w-10 bg-uva" />
					</div>
				</div>
			</div>
		</div>
	)
}
