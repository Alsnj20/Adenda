import { useEffect, useRef, useState } from "react"

function Contador({
	hasta,
	activo,
	prefijo = "",
	sufijo = "",
	separadorMiles = false,
	duracionMs = 1100,
}: {
	hasta: number
	activo: boolean
	prefijo?: string
	sufijo?: string
	separadorMiles?: boolean
	duracionMs?: number
}) {
	const [valor, setValor] = useState(() => {
		if (typeof window === "undefined") return hasta
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches
			? hasta
			: 0
	})

	useEffect(() => {
		if (!activo) return
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			return
		}
		let frameId = 0
		const inicio = performance.now()
		const tick = (ahora: number) => {
			const progreso = Math.min(1, (ahora - inicio) / duracionMs)
			const eased = 1 - (1 - progreso) ** 3
			setValor(Math.round(eased * hasta))
			if (progreso < 1) {
				frameId = requestAnimationFrame(tick)
			}
		}
		frameId = requestAnimationFrame(tick)
		return () => cancelAnimationFrame(frameId)
	}, [activo, hasta, duracionMs])

	const formateado = separadorMiles
		? valor.toLocaleString("en-US")
		: String(valor)
	return (
		<span className="tabular-nums">
			{prefijo}
			{formateado}
			{sufijo}
		</span>
	)
}

const METRICAS = [
	{
		etiqueta: "Incremento asegurado",
		hasta: 2000,
		prefijo: "+$",
		sufijo: "",
		separadorMiles: true,
		duracionMs: 1200,
		detalle: "Fondeo extra bloqueado en bóveda",
		borde: "border-t-accion",
		texto: "text-accion",
	},
	{
		etiqueta: "Consenso atómico",
		hasta: 4,
		prefijo: "",
		sufijo: "/4 FIRMAS",
		separadorMiles: false,
		duracionMs: 900,
		detalle: "Solo cliente y nodos afectados",
		borde: "border-t-rosa",
		texto: "text-rosa",
	},
	{
		etiqueta: "Ejecución en Stellar",
		hasta: 1,
		prefijo: "",
		sufijo: " TX",
		separadorMiles: false,
		duracionMs: 700,
		detalle: "Un solo lote, sin pagos partidos",
		borde: "border-t-aqua",
		texto: "text-aqua",
	},
	{
		etiqueta: "Ajuste de plazo",
		hasta: 2,
		prefijo: "+",
		sufijo: " SEM",
		separadorMiles: false,
		duracionMs: 850,
		detalle: "Nuevo calendario firmado en cadena",
		borde: "border-t-uva",
		texto: "text-uva",
	},
] as const

export function AdendaEnNumeros() {
	const ref = useRef<HTMLDivElement>(null)
	const [visible, setVisible] = useState(() => {
		if (typeof window === "undefined") return true
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches
	})

	useEffect(() => {
		if (visible) return
		const el = ref.current
		if (!el || typeof IntersectionObserver === "undefined") {
			return
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					setVisible(true)
					observer.disconnect()
				}
			},
			{ threshold: 0.25 },
		)
		observer.observe(el)
		return () => observer.disconnect()
	}, [visible])

	return (
		<div
			ref={ref}
			className="grid gap-10 border-0 border-t border-solid border-texto-inverso/12 py-20 lg:py-28"
		>
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="grid gap-3">
					<span className="w-fit bg-accion px-3 py-1 font-etiqueta text-[11px] font-semibold tracking-wider text-accion-texto uppercase">
						Una adenda, en números
					</span>
					<h3 className="m-0 font-marca text-[clamp(1.7rem,2.6vw,2.5rem)] leading-[1.1] font-normal text-texto-inverso">
						Lo que mueve una sola firma colectiva
					</h3>
				</div>
				<span className="font-etiqueta text-xs text-texto-inverso-suave">
					Los nodos no afectados no firman
				</span>
			</div>

			<dl className="m-0 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
				{METRICAS.map((m, idx) => (
					<div
						key={m.etiqueta}
						style={{ transitionDelay: `${idx * 70}ms` }}
						className={`grid content-between gap-4 border-0 border-t-4 border-solid bg-panel p-6 transition-all duration-500 sm:p-7 ${m.borde} ${
							visible
								? "translate-y-0 opacity-100"
								: "translate-y-4 opacity-0"
						}`}
					>
						<dt className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-inverso-suave uppercase">
							{m.etiqueta}
						</dt>
						<dd
							className={`m-0 font-marca text-[clamp(2.1rem,3.3vw,3.15rem)] leading-none font-normal tracking-tight ${m.texto}`}
						>
							<Contador
								hasta={m.hasta}
								activo={visible}
								prefijo={m.prefijo}
								sufijo={m.sufijo}
								separadorMiles={m.separadorMiles}
								duracionMs={m.duracionMs}
							/>
						</dd>
						<p className="m-0 text-xs leading-relaxed text-texto-inverso-suave">
							{m.detalle}
						</p>
					</div>
				))}
			</dl>
		</div>
	)
}
