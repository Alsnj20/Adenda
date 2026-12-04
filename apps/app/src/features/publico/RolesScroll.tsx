import { useEffect, useRef, useState } from "react"
import { ROLES } from "./datosLanding"

export function RolesScroll() {
	const pistaRef = useRef<HTMLDivElement>(null)
	const listaRef = useRef<HTMLDivElement>(null)
	const [activoScroll, setActivoScroll] = useState<number | null>(null)
	const [hoverIdx, setHoverIdx] = useState<number | null>(null)

	useEffect(() => {
		if (
			typeof window === "undefined" ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches
		) {
			return
		}
		const pista = pistaRef.current
		const lista = listaRef.current
		if (!pista || !lista) return

		let frameId = 0

		const actualizar = () => {
			frameId = 0
			const vh = window.innerHeight || 1
			let siguiente: number | null = null

			if (window.innerWidth >= 1024) {
				const rect = pista.getBoundingClientRect()
				const recorrido = Math.max(1, pista.offsetHeight - vh)
				const progreso = Math.min(1, Math.max(0, -rect.top / recorrido))
				if (progreso >= 0.14 && progreso < 0.4) siguiente = 0
				else if (progreso >= 0.4 && progreso < 0.66) siguiente = 1
				else if (progreso >= 0.66 && progreso < 0.88) siguiente = 2
				else siguiente = null
			} else {
				const rect = lista.getBoundingClientRect()
				const inicio = vh * 0.65
				const recorrido = Math.max(1, inicio + rect.height * 0.35)
				const progreso = (inicio - rect.top) / recorrido
				if (progreso >= 0.05 && progreso <= 0.95) {
					siguiente = Math.min(
						ROLES.length - 1,
						Math.max(0, Math.floor(progreso * ROLES.length)),
					)
				}
			}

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
			id="roles"
			className="scroll-mt-16 bg-superficie-menta"
			aria-labelledby="titulo-roles"
		>
			<div ref={pistaRef} className="relative lg:min-h-[210vh]">
				<div className="lg:sticky lg:top-16 lg:flex lg:min-h-[calc(100vh-4rem)] lg:items-center">
					<div className="mx-auto grid w-full max-w-[1200px] gap-10 px-4 py-16 md:px-8 lg:py-12">
						<div className="flex flex-wrap items-end justify-between gap-4">
							<div className="grid gap-3">
								<span className="w-fit bg-rosa px-3 py-1 font-etiqueta text-[11px] tracking-wider text-accion-texto uppercase">
									Quién eres
								</span>
								<h2
									id="titulo-roles"
									className="m-0 font-marca text-[clamp(2rem,1.2rem+2.5vw,3rem)] leading-[1.1] font-normal text-texto"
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

						<div
							ref={listaRef}
							className="flex flex-col gap-4 lg:flex-row"
							onMouseLeave={() => setHoverIdx(null)}
						>
							{ROLES.map((rol, idx) => {
								const enfocada = activo === idx
								return (
									<article
										key={rol.numero}
										onMouseEnter={() => setHoverIdx(idx)}
										onClick={() =>
											setHoverIdx((prev) => (prev === idx ? null : idx))
										}
										className={`flex min-w-0 cursor-pointer flex-col justify-between gap-7 border-0 border-t-4 border-solid p-6 transition-[flex-grow,background-color,border-color,transform,box-shadow] duration-500 ease-out sm:p-7 ${
											enfocada
												? `${rol.bordeActivo} ${rol.fondoActivo} shadow-[0_14px_32px_rgba(11,13,11,0.06)] lg:-translate-y-1 lg:flex-[1.85]`
												: `${rol.bordeActivo} bg-superficie lg:flex-[1]`
										}`}
									>
										<div className="flex items-start justify-between gap-4">
											<div className="grid gap-2.5">
												<span
													className={`w-fit px-2.5 py-1 font-etiqueta text-[11px] font-semibold uppercase ${rol.colorEtiqueta}`}
												>
													{rol.etiqueta}
												</span>
												<h3 className="m-0 font-marca text-2xl font-normal text-texto sm:text-[1.75rem]">
													{rol.titulo}
												</h3>
											</div>
											<span
												className={`font-marca text-4xl leading-none font-normal transition-all duration-300 select-none ${
													enfocada
														? `${rol.numeroActivo} scale-110`
														: "text-texto/20"
												}`}
											>
												{rol.numero}
											</span>
										</div>

										<dl className="m-0 grid gap-3 border-0 border-t border-solid border-borde pt-5">
											{rol.columnas.map((col) => (
												<div
													key={col.clave}
													className="flex items-baseline justify-between gap-4"
												>
													<dt className="font-etiqueta text-[11px] tracking-wider text-texto uppercase">
														{col.clave}
													</dt>
													<dd className="m-0 text-right text-sm text-texto-secundario">
														{col.valor}
													</dd>
												</div>
											))}
										</dl>
									</article>
								)
							})}
						</div>
					</div>
				</div>
			</div>
		</section>
	)
}
