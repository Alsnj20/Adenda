import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { botonPrimario } from "../../styles/controles"
import { BLOQUES_QUE_ES } from "./datosQueEs"
import { TextoAnimado } from "./TextoAnimado"
import { useBloquesQueEs } from "./useBloquesQueEs"

export function QueEsAdendaScroll({
	roomWorkflow = false,
}: {
	roomWorkflow?: boolean
}) {
	const contenedorRef = useRef<HTMLDivElement>(null)
	const { activo, abiertos, articulos, contenidos, encabezados, irABloque } =
		useBloquesQueEs()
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

	return (
		<section
			id="que-es"
			className="scroll-mt-16 bg-fondo-niebla"
			aria-labelledby="titulo-que-es"
		>
			<div
				ref={contenedorRef}
				className="mx-auto grid w-full max-w-[1120px] gap-5 px-4 py-14 [overflow-anchor:none] sm:gap-7 md:px-8 lg:py-20"
			>
				<div className="flex flex-wrap items-end justify-between gap-4">
					<div className="grid gap-3">
						<span className="w-fit bg-navegacion px-3 py-1 font-etiqueta text-[11px] tracking-wider text-accion uppercase">
							Qué es Adenda
						</span>
						<h2
							id="titulo-que-es"
							aria-label="El cambio y su plata, en un solo acuerdo"
							className="m-0 max-w-2xl font-marca text-[clamp(1.9rem,1.2rem+2.3vw,3rem)] leading-[1.08] font-semibold text-texto"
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
							Adenda convierte cada cambio del proyecto en un acuerdo firmado
							con pagos vinculados a entregables.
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
						const abierto = abiertos.includes(idx)
						const enFoco = activo === idx
						return (
							<article
								key={bloque.numero}
								ref={(elemento) => {
									articulos.current[idx] = elemento
								}}
								className={`border-0 border-s-4 border-solid bg-superficie-menta transition-[border-color,box-shadow,opacity] duration-300 motion-reduce:transition-none ${
									abierto
										? `${bloque.bordeActivo} ${enFoco ? "shadow-[0_12px_32px_rgba(11,13,11,0.06)]" : ""}`
										: "border-s-borde opacity-75 hover:opacity-100"
								}`}
							>
								<button
									type="button"
									onClick={() => irABloque(idx)}
									ref={(elemento) => {
										encabezados.current[idx] = elemento
									}}
									aria-controls={`que-es-bloque-${bloque.numero}`}
									aria-current={enFoco || undefined}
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
										<h3 className="m-0 font-marca text-xl font-semibold text-texto sm:text-2xl">
											{bloque.titulo}
										</h3>
									</div>
									<span
										aria-hidden="true"
										className="shrink-0 font-etiqueta text-xs text-texto-secundario"
									>
										{abierto ? "↑" : "+"}
									</span>
								</button>

								<div
									id={`que-es-bloque-${bloque.numero}`}
									aria-hidden={!abierto}
									className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
										abierto
											? "grid-rows-[1fr] opacity-100"
											: "grid-rows-[0fr] opacity-0"
									}`}
								>
									<div className="min-h-0 overflow-hidden">
										<div
											ref={(elemento) => {
												contenidos.current[idx] = elemento
											}}
											className="grid gap-3 border-0 border-t border-solid border-verde-ir/15 px-4 pt-3 pb-4 sm:gap-5 sm:px-7 sm:pt-4 sm:pb-7"
										>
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
										i === activo ? `w-10 ${b.barraActiva}` : "w-4 bg-borde"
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
							to={roomWorkflow ? "/auth" : "/overview"}
							className={`${botonPrimario} min-h-13 px-9 py-3.5 text-base font-medium shadow-[0_10px_24px_rgba(11,13,11,0.1)] transition-transform duration-150 hover:-translate-y-0.5`}
						>
							{roomWorkflow ? "Entrar a Adenda →" : "Ver demo en vivo →"}
						</Link>
					</div>
				</div>
			</div>
		</section>
	)
}
