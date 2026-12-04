import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { botonPrimario } from "../../styles/controles"
import { BLOQUES_QUE_ES, PUNTOS_SCROLL } from "./datosQueEs"
import { TextoAnimado } from "./TextoAnimado"

export function QueEsAdendaScroll({
	roomWorkflow = false,
}: {
	roomWorkflow?: boolean
}) {
	const contenedorRef = useRef<HTMLDivElement>(null)
	const destinoScrollRef = useRef<number | null>(null)
	const bloqueoHastaRef = useRef(0)
	const [activo, setActivo] = useState(0)
	const [tituloVisible, setTituloVisible] = useState(() => {
		if (typeof window === "undefined") return true
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches
	})

	useEffect(() => {
		if (tituloVisible) return
		const el = contenedorRef.current
		if (!el || typeof IntersectionObserver === "undefined") return
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					setTituloVisible(true)
					observer.disconnect()
				}
			},
			{ threshold: 0.08 },
		)
		observer.observe(el)
		return () => observer.disconnect()
	}, [tituloVisible])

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

		const liberarBloqueo = () => {
			destinoScrollRef.current = null
			bloqueoHastaRef.current = 0
		}

		const actualizar = () => {
			frameId = 0
			if (destinoScrollRef.current !== null) {
				const cerca = Math.abs(window.scrollY - destinoScrollRef.current) < 28
				if (!cerca && performance.now() < bloqueoHastaRef.current) return
				liberarBloqueo()
			}
			const rect = contenedor.getBoundingClientRect()
			const vh = window.innerHeight || 1
			const recorrido = Math.max(1, contenedor.offsetHeight - vh)
			const progreso = Math.min(1, Math.max(0, -rect.top / recorrido))
			const siguiente = progreso < 0.34 ? 0 : progreso < 0.68 ? 1 : 2
			setActivo((prev) => (prev === siguiente ? prev : siguiente))
		}

		const alScroll = () => {
			if (!frameId) frameId = requestAnimationFrame(actualizar)
		}

		frameId = requestAnimationFrame(actualizar)
		window.addEventListener("scroll", alScroll, { passive: true })
		window.addEventListener("resize", alScroll, { passive: true })
		window.addEventListener("wheel", liberarBloqueo, { passive: true })
		window.addEventListener("touchstart", liberarBloqueo, { passive: true })
		return () => {
			if (frameId) cancelAnimationFrame(frameId)
			window.removeEventListener("scroll", alScroll)
			window.removeEventListener("resize", alScroll)
			window.removeEventListener("wheel", liberarBloqueo)
			window.removeEventListener("touchstart", liberarBloqueo)
		}
	}, [])

	const irABloque = (idx: number) => {
		setActivo(idx)
		const contenedor = contenedorRef.current
		if (!contenedor || typeof window === "undefined") return
		const topAbsoluto = window.scrollY + contenedor.getBoundingClientRect().top
		const recorrido = Math.max(1, contenedor.offsetHeight - window.innerHeight)
		const destino = topAbsoluto + recorrido * PUNTOS_SCROLL[idx]!
		destinoScrollRef.current = destino
		bloqueoHastaRef.current = performance.now() + 750
		window.scrollTo({ top: destino, behavior: "smooth" })
	}

	return (
		<section
			id="que-es"
			className="scroll-mt-16 bg-fondo-niebla"
			aria-labelledby="titulo-que-es"
		>
			<div ref={contenedorRef} className="relative min-h-[215svh] lg:min-h-[235vh]">
				<div className="sticky top-14 flex min-h-[calc(100svh-3.5rem)] items-center sm:top-16 sm:min-h-[calc(100svh-4rem)]">
					<div className="mx-auto grid w-full max-w-[1120px] gap-4 px-4 py-6 sm:gap-7 sm:py-10 md:px-8">
						<div className="flex flex-wrap items-end justify-between gap-4">
							<div className="grid gap-3">
								<span className="w-fit bg-navegacion px-3 py-1 font-etiqueta text-[11px] tracking-wider text-accion uppercase">
									Qué es Adenda
								</span>
								<h2
									id="titulo-que-es"
									aria-label="El cambio y su plata, en un solo acuerdo"
									className="m-0 max-w-2xl font-marca text-[clamp(1.9rem,1.2rem+2.3vw,3rem)] leading-[1.08] font-normal text-texto"
								>
									{tituloVisible ? (
										<TextoAnimado
											texto="El cambio y su plata, en un solo acuerdo"
											pasoMs={22}
											inicioMs={40}
										/>
									) : (
										<span className="opacity-0">
											El cambio y su plata, en un solo acuerdo
										</span>
									)}
								</h2>
								<p className="m-0 max-w-xl text-sm text-texto-secundario sm:text-base">
									Adenda convierte cada cambio del proyecto en un acuerdo
									firmado que se paga solo.
								</p>
							</div>
							<span
								className="font-marca text-[4.5rem] leading-none font-normal text-texto/8 select-none"
								aria-hidden="true"
							>
								01
							</span>
						</div>

						<div className="grid gap-3">
							{BLOQUES_QUE_ES.map((bloque, idx) => {
								const abierto = activo === idx
								return (
									<article
										key={bloque.numero}
										className={`border-0 border-s-4 border-solid bg-superficie-menta transition-all duration-300 ${
											abierto
												? `${bloque.bordeActivo} shadow-[0_12px_32px_rgba(11,13,11,0.06)]`
												: "border-s-borde opacity-75 hover:opacity-100"
										}`}
									>
										<button
											type="button"
											onClick={() => irABloque(idx)}
											aria-expanded={abierto}
											className="flex w-full cursor-pointer items-center justify-between gap-4 border-0 bg-transparent px-5 py-4 text-left sm:px-7 sm:py-5"
										>
											<div className="flex flex-wrap items-center gap-3 sm:gap-4">
												<span
													className={`px-2 py-0.5 font-etiqueta text-[11px] font-semibold tracking-wider uppercase transition-colors duration-300 ${
														abierto
															? bloque.badgeActivo
															: "bg-exito-fondo/70 text-texto-secundario"
													}`}
												>
													{bloque.numero} · {bloque.etiqueta}
												</span>
												<h3
													className={`m-0 font-marca font-normal text-texto transition-all duration-300 ${
														abierto
															? "text-xl sm:text-2xl"
															: "text-base sm:text-lg"
													}`}
												>
													{bloque.titulo}
												</h3>
											</div>
											<span
												aria-hidden="true"
												className="shrink-0 font-etiqueta text-xs text-texto-secundario"
											>
												{abierto ? "—" : "+"}
											</span>
										</button>

										<div
											className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
												abierto
													? "grid-rows-[1fr] opacity-100"
													: "grid-rows-[0fr] opacity-0"
											}`}
										>
											<div className="overflow-hidden">
												<div className="grid gap-3 border-0 border-t border-solid border-verde-ir/15 px-4 pt-3 pb-4 sm:gap-5 sm:px-7 sm:pt-4 sm:pb-7">
													<p className="m-0 max-w-2xl text-xs leading-relaxed text-texto-secundario sm:text-base">
														{bloque.resumen}
													</p>

													{bloque.tipo === "lista" ? (
														<ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-3 sm:gap-3">
															{bloque.puntos.map((punto, pIdx) => (
																<li
																	key={punto}
																	style={{ animationDelay: `${pIdx * 70}ms` }}
																	className={`flex items-start gap-2.5 bg-exito-fondo/60 p-3 text-xs text-texto sm:p-4 sm:text-sm ${abierto ? "adenda-entrar" : ""}`}
																>
																	<span
																		className={`mt-1 size-2 shrink-0 sm:size-2.5 ${bloque.colorPunto}`}
																		aria-hidden="true"
																	/>
																	<span>{punto}</span>
																</li>
															))}
														</ul>
													) : (
														<div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
															{bloque.estados.map((item, eIdx) => (
																<div
																	key={item.estado}
																	style={{ animationDelay: `${eIdx * 80}ms` }}
																	className={`grid gap-1 p-3 sm:gap-1.5 sm:p-5 ${item.clase} ${abierto ? "adenda-entrar" : ""}`}
																>
																	<div className="flex items-baseline justify-between gap-2">
																		<span className="font-etiqueta text-xs font-semibold tracking-wider uppercase">
																			{item.estado}
																		</span>
																		<span className="font-marca text-lg font-medium">
																			{item.accion}
																		</span>
																	</div>
																	<span className="text-xs opacity-85">
																		{item.detalle}
																	</span>
																</div>
															))}
														</div>
													)}
												</div>
											</div>
										</div>
									</article>
								)
							})}
						</div>

						<div className="grid justify-items-center gap-4 pt-2 text-center">
							<div className="flex items-center gap-3">
								<span className="font-etiqueta text-xs text-texto-secundario">
									0{activo + 1} / 03
								</span>
								<div className="flex items-center gap-1.5" aria-hidden="true">
									{BLOQUES_QUE_ES.map((b, i) => (
										<span
											key={b.numero}
											className={`h-1.5 transition-all duration-300 ${
												i === activo
													? `w-10 ${b.barraActiva}`
													: "w-4 bg-borde"
											}`}
										/>
									))}
								</div>
							</div>

							<div className="grid justify-items-center gap-2">
								<span className="font-etiqueta text-xs tracking-[0.16em] text-texto-secundario uppercase">
									Pruébalo ahora
								</span>
								<Link
									to={roomWorkflow ? "/proyectos" : "/overview"}
									className={`${botonPrimario} min-h-13 px-9 py-3.5 text-base font-medium shadow-[0_10px_24px_rgba(11,13,11,0.1)] transition-transform duration-150 hover:-translate-y-0.5`}
								>
									{roomWorkflow ? "Mis proyectos →" : "Ver demo en vivo →"}
								</Link>
							</div>
						</div>
					</div>
				</div>
			</div>
		</section>
	)
}
