import { useEffect, useState } from "react"

const FIRMANTES = [
	{ id: "cliente", etiqueta: "Cliente", color: "bg-accion text-accion-texto" },
	{ id: "diseno", etiqueta: "Diseño", color: "bg-rosa text-accion-texto" },
	{ id: "datos", etiqueta: "Datos", color: "bg-aqua text-accion-texto" },
	{ id: "auditoria", etiqueta: "Auditoría", color: "bg-uva text-accion-texto" },
] as const

const SECUENCIA = [
	{ firmados: 1, fondeado: 1000, etiqueta: "Cliente fondea y firma" },
	{ firmados: 2, fondeado: 2000, etiqueta: "Diseño aprueba su nodo" },
	{ firmados: 3, fondeado: 2000, etiqueta: "Datos confirma dependencias" },
	{ firmados: 4, fondeado: 2000, etiqueta: "4/4 firmas · versión v2 activa" },
] as const

export function HeroAdendaInteractiva() {
	const [pausado, setPausado] = useState(() => {
		if (typeof window === "undefined") return true
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches
	})
	const [firmadosSet, setFirmadosSet] = useState<string[]>(() =>
		FIRMANTES.map((f) => f.id),
	)
	const [pasoAuto, setPasoAuto] = useState(3)
	const [fondeado, setFondeado] = useState(2000)

	useEffect(() => {
		if (pausado) return
		const id = window.setInterval(() => {
			setPasoAuto((prev) => {
				const siguiente = (prev + 1) % SECUENCIA.length
				const estado = SECUENCIA[siguiente]!
				setFirmadosSet(
					FIRMANTES.slice(0, estado.firmados).map((item) => item.id),
				)
				setFondeado(estado.fondeado)
				return siguiente
			})
		}, 1300)
		return () => window.clearInterval(id)
	}, [pausado])

	const toggleFirmante = (id: string) => {
		setPausado(true)
		setFirmadosSet((prev) => {
			const existe = prev.includes(id)
			const next = existe ? prev.filter((item) => item !== id) : [...prev, id]
			setFondeado(next.includes("cliente") ? 2000 : 0)
			return next
		})
	}

	const cantidad = firmadosSet.length
	const pctFirmas = Math.round((cantidad / FIRMANTES.length) * 100)
	const pctFondeo = Math.round((fondeado / 2000) * 100)
	const activa = cantidad === FIRMANTES.length && fondeado >= 2000

	return (
		<div className="adenda-entrar-3 relative grid gap-6 overflow-hidden border border-solid border-texto-inverso/12 border-t-4 border-t-accion bg-panel p-7 sm:p-8">
			<span
				aria-hidden="true"
				className="pointer-events-none absolute -end-2 -top-5 font-marca text-[7.5rem] leading-none font-normal text-texto-inverso/[0.04] select-none"
			>
				v2
			</span>

			<div className="relative flex items-center justify-between gap-3">
				<span className="bg-accion px-2.5 py-1 font-etiqueta text-[11px] font-semibold tracking-[0.14em] text-accion-texto uppercase">
					Adenda #1 · v1→v2
				</span>
				<button
					type="button"
					onClick={() => setPausado((v) => !v)}
					className="min-h-8 cursor-pointer border border-solid border-texto-inverso/15 bg-navegacion px-2.5 py-1 font-etiqueta text-[10px] tracking-wider text-texto-inverso-suave uppercase transition-colors hover:border-accion hover:text-texto-inverso"
				>
					{pausado ? "Reanudar" : "Pausar"}
				</button>
			</div>

			<div className="relative flex flex-wrap items-baseline justify-between gap-2">
				<p
					className={`m-0 font-marca text-[clamp(2.25rem,3.4vw,3.1rem)] leading-none font-normal transition-colors duration-300 ${
						activa ? "text-accion" : "text-texto-inverso"
					}`}
				>
					+$2,000
				</p>
				<span className="font-etiqueta text-[11px] text-texto-inverso-suave">
					{pausado ? "Haz clic para firmar" : SECUENCIA[pasoAuto]?.etiqueta}
				</span>
			</div>

			<div className="relative grid gap-3 border border-solid border-texto-inverso/10 bg-navegacion p-4">
				<div className="flex items-center justify-between gap-2 font-etiqueta text-[11px]">
					<span className="text-accion">
						FIRMAS {cantidad}/{FIRMANTES.length}
					</span>
					<span className="text-texto-inverso-suave">5 SEGUNDOS</span>
				</div>
				<div className="h-1.5 overflow-hidden bg-panel">
					<div
						className="h-full bg-accion transition-[width] duration-300 ease-out"
						style={{ width: `${pctFirmas}%` }}
					/>
				</div>
				<div className="grid grid-cols-2 gap-2 font-etiqueta text-xs font-semibold">
					{FIRMANTES.map((item) => {
						const firmado = firmadosSet.includes(item.id)
						return (
							<button
								key={item.id}
								type="button"
								onClick={() => toggleFirmante(item.id)}
								className={`flex min-h-10 cursor-pointer items-center justify-between gap-1.5 border-0 px-3 py-2 text-left transition-all duration-200 hover:-translate-y-0.5 ${
									firmado
										? item.color
										: "bg-panel text-texto-inverso-suave hover:text-texto-inverso"
								}`}
							>
								<span>{item.etiqueta}</span>
								<span aria-hidden="true">{firmado ? "✓" : "○"}</span>
							</button>
						)
					})}
				</div>
			</div>

			<div className="relative grid gap-3">
				<div className="flex items-center justify-between font-etiqueta text-[11px]">
					<span className="text-accion">
						FONDEO ${fondeado.toLocaleString("en-US")}/$2,000
					</span>
					<span className="text-texto-inverso-suave">3 PAGOS · 1 TX</span>
				</div>
				<div className="h-1.5 overflow-hidden bg-navegacion">
					<div
						className="h-full bg-accion transition-[width] duration-300 ease-out"
						style={{ width: `${pctFondeo}%` }}
					/>
				</div>
				<div
					className={`px-3 py-3 text-center font-etiqueta text-xs font-semibold tracking-wider uppercase transition-colors duration-300 ${
						activa
							? "bg-accion text-accion-texto"
							: "bg-navegacion text-texto-inverso-suave"
					}`}
				>
					{activa
						? "✓ ACTIVA · v2 · 1 TX ATÓMICA"
						: `Esperando ${FIRMANTES.length - cantidad} firma${FIRMANTES.length - cantidad === 1 ? "" : "s"} para activar`}
				</div>
			</div>
		</div>
	)
}
