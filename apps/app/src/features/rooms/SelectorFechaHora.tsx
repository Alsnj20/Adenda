import { useEffect, useRef, useState } from "react"
import { campo } from "../../styles/controles"

const MESES = [
	"Enero",
	"Febrero",
	"Marzo",
	"Abril",
	"Mayo",
	"Junio",
	"Julio",
	"Agosto",
	"Septiembre",
	"Octubre",
	"Noviembre",
	"Diciembre",
] as const

const MESES_CORTOS = [
	"ene",
	"feb",
	"mar",
	"abr",
	"may",
	"jun",
	"jul",
	"ago",
	"sep",
	"oct",
	"nov",
	"dic",
] as const

const HORAS = Array.from({ length: 24 }, (_, hora) => hora)
const DIAS_SEMANA = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"] as const

const ATAJOS = [
	{ etiqueta: "+3 días", dias: 3 },
	{ etiqueta: "+1 sem", dias: 7 },
	{ etiqueta: "+2 sem", dias: 14 },
	{ etiqueta: "+1 mes", dias: 30 },
] as const

const pad = (n: number) => String(n).padStart(2, "0")

function parsearValor(value: string): Date | null {
	if (!value) return null
	const d = new Date(value)
	return Number.isNaN(d.getTime()) ? null : d
}

function aIsoLocal(d: Date): string {
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatoVisible(d: Date): string {
	return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]} ${d.getFullYear()} · ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function SelectorFechaHora({
	value,
	onChange,
	required = false,
}: {
	value: string
	onChange: (value: string) => void
	required?: boolean
}) {
	const actual = parsearValor(value)
	const hoy = new Date()
	const [abierto, setAbierto] = useState(false)
	const [vistaAnio, setVistaAnio] = useState(
		() => actual?.getFullYear() ?? hoy.getFullYear(),
	)
	const [vistaMes, setVistaMes] = useState(
		() => actual?.getMonth() ?? hoy.getMonth(),
	)
	const cajaRef = useRef<HTMLDivElement>(null)

	useEffect(() => {
		if (!abierto) return
		const alClickFuera = (e: MouseEvent) => {
			if (cajaRef.current && !cajaRef.current.contains(e.target as Node)) {
				setAbierto(false)
			}
		}
		const alTecla = (e: KeyboardEvent) => {
			if (e.key === "Escape") setAbierto(false)
		}
		document.addEventListener("mousedown", alClickFuera)
		document.addEventListener("keydown", alTecla)
		return () => {
			document.removeEventListener("mousedown", alClickFuera)
			document.removeEventListener("keydown", alTecla)
		}
	}, [abierto])

	const hora = actual ? actual.getHours() : 18
	const minuto = actual ? actual.getMinutes() : 0

	const primerDiaMes = new Date(vistaAnio, vistaMes, 1)
	const offsetInicio = (primerDiaMes.getDay() + 6) % 7
	const diasEnMes = new Date(vistaAnio, vistaMes + 1, 0).getDate()
	const dias = Array.from({ length: diasEnMes }, (_, i) => i + 1)

	const moverMes = (delta: number) => {
		const d = new Date(vistaAnio, vistaMes + delta, 1)
		setVistaAnio(d.getFullYear())
		setVistaMes(d.getMonth())
	}

	const elegirDia = (dia: number) => {
		const nueva = new Date(vistaAnio, vistaMes, dia, hora, minuto)
		onChange(aIsoLocal(nueva))
	}

	const elegirHora = (nuevaHora: number, nuevoMinuto: number) => {
		const base = actual ?? new Date(vistaAnio, vistaMes, hoy.getDate())
		const nueva = new Date(
			base.getFullYear(),
			base.getMonth(),
			base.getDate(),
			nuevaHora,
			nuevoMinuto,
		)
		onChange(aIsoLocal(nueva))
	}

	const aplicarAtajo = (dias: number) => {
		const d = new Date()
		d.setDate(d.getDate() + dias)
		d.setHours(18, 0, 0, 0)
		setVistaAnio(d.getFullYear())
		setVistaMes(d.getMonth())
		onChange(aIsoLocal(d))
	}

	const esHoy = (dia: number) =>
		vistaAnio === hoy.getFullYear() &&
		vistaMes === hoy.getMonth() &&
		dia === hoy.getDate()

	const esSeleccionado = (dia: number) =>
		actual !== null &&
		vistaAnio === actual.getFullYear() &&
		vistaMes === actual.getMonth() &&
		dia === actual.getDate()

	const esPasado = (dia: number) => {
		const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
		return new Date(vistaAnio, vistaMes, dia) < inicioHoy
	}

	return (
		<div ref={cajaRef} className="relative">
			<input
				type="text"
				required={required}
				value={value}
				onChange={() => {}}
				tabIndex={-1}
				aria-hidden="true"
				className="pointer-events-none absolute inset-x-0 bottom-0 h-0 opacity-0"
			/>

			<button
				type="button"
				onClick={() => setAbierto((v) => !v)}
				aria-expanded={abierto}
				className={`${campo} flex w-full cursor-pointer items-center justify-between gap-2 bg-superficie text-left font-normal ${
					actual ? "text-texto" : "text-texto-secundario"
				}`}
			>
				<span className="truncate font-etiqueta text-xs">
					{actual ? formatoVisible(actual) : "Selecciona fecha y hora"}
				</span>
				<svg
					viewBox="0 0 16 16"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.4"
					className="size-4 shrink-0 text-texto-secundario"
					aria-hidden="true"
				>
					<rect x="2" y="3" width="12" height="11" />
					<path d="M5 1.5v3M11 1.5v3M2 6.5h12" />
				</svg>
			</button>

			{abierto && (
				<>
					<div
						aria-hidden="true"
						onClick={() => setAbierto(false)}
						className="fixed inset-0 z-40 bg-navegacion/60 sm:hidden"
					/>
					<div className="fixed inset-x-3 bottom-3 z-50 grid max-h-[85svh] gap-3.5 overflow-y-auto border border-solid border-texto-inverso/15 border-t-4 border-t-accion bg-navegacion p-4 text-texto-inverso shadow-[0_18px_48px_rgba(11,13,11,0.35)] sm:absolute sm:inset-x-auto sm:right-0 sm:bottom-auto sm:mt-2 sm:max-h-none sm:w-[19.5rem] sm:overflow-visible">
						<div className="grid grid-cols-4 gap-1.5">
							{ATAJOS.map((a) => (
								<button
									key={a.etiqueta}
									type="button"
									onClick={() => aplicarAtajo(a.dias)}
									className="min-h-7 cursor-pointer border-0 bg-panel px-1.5 py-1 font-etiqueta text-[10px] text-texto-inverso-suave transition-colors hover:bg-accion hover:text-accion-texto"
								>
									{a.etiqueta}
								</button>
							))}
						</div>

						<div className="flex items-center justify-between gap-2">
							<button
								type="button"
								onClick={() => moverMes(-1)}
								aria-label="Mes anterior"
								className="grid size-8 cursor-pointer place-items-center border border-solid border-texto-inverso/15 bg-panel font-etiqueta text-xs text-texto-inverso hover:border-accion hover:text-accion"
							>
								←
							</button>
							<span className="font-marca text-sm font-medium text-texto-inverso">
								{MESES[vistaMes]} {vistaAnio}
							</span>
							<button
								type="button"
								onClick={() => moverMes(1)}
								aria-label="Mes siguiente"
								className="grid size-8 cursor-pointer place-items-center border border-solid border-texto-inverso/15 bg-panel font-etiqueta text-xs text-texto-inverso hover:border-accion hover:text-accion"
							>
								→
							</button>
						</div>

						<div className="grid grid-cols-7 gap-1 text-center">
							{DIAS_SEMANA.map((d) => (
								<span
									key={d}
									className="py-1 font-etiqueta text-[10px] text-texto-inverso-suave uppercase"
								>
									{d}
								</span>
							))}
							{dias.map((dia) => (
								<button
									key={dia}
									style={
										dia === 1
											? { gridColumnStart: offsetInicio + 1 }
											: undefined
									}
									type="button"
									onClick={() => elegirDia(dia)}
									className={`grid h-8 cursor-pointer place-items-center border border-solid font-etiqueta text-xs transition-colors ${
										esSeleccionado(dia)
											? "border-accion bg-accion font-semibold text-accion-texto"
											: esHoy(dia)
												? "border-accion/50 bg-panel text-accion hover:bg-accion/20"
												: esPasado(dia)
													? "border-transparent bg-transparent text-texto-inverso-suave/40 hover:bg-panel"
													: "border-transparent bg-transparent text-texto-inverso hover:bg-panel"
									}`}
								>
									{dia}
								</button>
							))}
						</div>

						<div className="flex flex-wrap items-center justify-between gap-2 border-0 border-t border-solid border-texto-inverso/12 pt-3">
							<div className="flex items-center gap-1.5">
								<span className="font-etiqueta text-[10px] tracking-wider text-texto-inverso-suave uppercase">
									Hora
								</span>
								<select
									aria-label="Hora"
									value={hora}
									onChange={(e) => elegirHora(Number(e.target.value), minuto)}
									className="h-8 cursor-pointer border border-solid border-texto-inverso/15 bg-panel px-2 font-etiqueta text-xs text-texto-inverso"
								>
									{HORAS.map((h) => (
										<option key={h} value={h}>
											{pad(h)}
										</option>
									))}
								</select>
								<span className="font-etiqueta text-xs text-texto-inverso-suave">
									:
								</span>
								<select
									aria-label="Minutos"
									value={minuto}
									onChange={(e) => elegirHora(hora, Number(e.target.value))}
									className="h-8 cursor-pointer border border-solid border-texto-inverso/15 bg-panel px-2 font-etiqueta text-xs text-texto-inverso"
								>
									{[...new Set([0, 15, 30, 45, minuto])]
										.sort((a, b) => a - b)
										.map((m) => (
											<option key={m} value={m}>
												{pad(m)}
											</option>
										))}
								</select>
							</div>

							<div className="flex items-center gap-2">
								{value && (
									<button
										type="button"
										onClick={() => onChange("")}
										className="cursor-pointer border-0 bg-transparent px-1.5 py-1 font-etiqueta text-[10px] text-texto-inverso-suave hover:text-texto-inverso"
									>
										Limpiar
									</button>
								)}
								<button
									type="button"
									onClick={() => setAbierto(false)}
									className="min-h-8 cursor-pointer border-0 bg-accion px-3 py-1 font-etiqueta text-[11px] font-semibold text-accion-texto uppercase"
								>
									Listo
								</button>
							</div>
						</div>
					</div>
				</>
			)}
		</div>
	)
}
