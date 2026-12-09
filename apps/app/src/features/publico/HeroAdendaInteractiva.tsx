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
	const [movimientoReducido] = useState(() => {
		if (typeof window === "undefined") return true
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches
	})
	const ultimoPaso = SECUENCIA.length - 1
	const [pasoAuto, setPasoAuto] = useState(movimientoReducido ? ultimoPaso : 0)
	const [pausado, setPausado] = useState(false)
	const [firmasManuales, setFirmasManuales] = useState<string[] | null>(null)
	const termino = pasoAuto === ultimoPaso
	const escena = SECUENCIA[pasoAuto]!
	const firmas =
		firmasManuales ?? FIRMANTES.slice(0, escena.firmados).map((item) => item.id)
	const fondeado = firmasManuales
		? firmas.includes("cliente")
			? 2000
			: 0
		: escena.fondeado

	useEffect(() => {
		if (pausado || termino) return
		const id = window.setTimeout(() => setPasoAuto(pasoAuto + 1), 1450)
		return () => window.clearTimeout(id)
	}, [pausado, pasoAuto, termino])

	function controlarReproduccion() {
		if (termino || firmasManuales) {
			setFirmasManuales(null)
			setPasoAuto(0)
			setPausado(false)
			return
		}
		setPausado((valor) => !valor)
	}

	const toggleFirmante = (id: string) => {
		setPausado(true)
		setFirmasManuales(
			firmas.includes(id)
				? firmas.filter((item) => item !== id)
				: [...firmas, id],
		)
	}

	const cantidad = firmas.length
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
					Ejemplo · Adenda #1
				</span>
				<button
					type="button"
					onClick={controlarReproduccion}
					className="min-h-8 cursor-pointer border border-solid border-texto-inverso/15 bg-navegacion px-2.5 py-1 font-etiqueta text-[10px] tracking-wider text-texto-inverso-suave uppercase transition-colors hover:border-accion hover:text-texto-inverso"
				>
					{termino || firmasManuales
						? "Repetir"
						: pausado
							? "Reanudar"
							: "Pausar"}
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
					{firmasManuales ? "Prueba a cambiar una firma" : escena.etiqueta}
				</span>
			</div>

			<div className="relative grid gap-3 border border-solid border-texto-inverso/10 bg-navegacion p-4">
				<div className="flex items-center justify-between gap-2 font-etiqueta text-[11px]">
					<span className="text-accion">
						FIRMAS {cantidad}/{FIRMANTES.length}
					</span>
					<span className="text-texto-inverso-suave">V1 → V2</span>
				</div>
				<div className="h-1.5 overflow-hidden bg-panel">
					<div
						className="h-full bg-accion transition-[width] duration-300 ease-out motion-reduce:transition-none"
						style={{ width: `${pctFirmas}%` }}
					/>
				</div>
				<div className="grid grid-cols-2 gap-2 font-etiqueta text-xs font-semibold">
					{FIRMANTES.map((item) => {
						const firmado = firmas.includes(item.id)
						return (
							<button
								key={item.id}
								type="button"
								aria-pressed={firmado}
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
						className="h-full bg-accion transition-[width] duration-300 ease-out motion-reduce:transition-none"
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
