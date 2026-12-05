import { useCallback, useEffect, useState } from "react"
import { botonPrimario } from "../../styles/controles"

interface PasoTour {
	kicker: string
	titulo: string
	descripcion: string
	objetivo?: string
	cta?: string
}

const PASOS_TOUR: readonly [PasoTour, PasoTour, PasoTour] = [
	{
		kicker: "01 · Empieza por aquí",
		titulo: "Dos formas de iniciar en Adenda",
		descripcion:
			"Puedes esperar la invitación de un proyecto en tu correo para unirte directo, o solicitar tu cuenta de empresa para crear proyectos, definir entregables y gestionar pagos.",
		objetivo: "inicio-proyectos",
	},
	{
		kicker: "02 · Firma en Stellar",
		titulo: "Y no te olvides de conectar tu wallet",
		descripcion:
			"Conecta Varial o Freighter en Testnet desde la barra superior cuando te toque aprobar un alcance, depositar fondos o liberar pagos. Nunca guardamos tus claves privadas.",
		objetivo: "wallet-topbar",
	},
	{
		kicker: "03 · Todo en orden",
		titulo: "Acuerdos claros, fondos asegurados y pagos por firma.",
		descripcion:
			"Cada entregable y cada cambio de alcance queda respaldado en Stellar, sin excels ni correos perdidos.",
		cta: "¡Listo, vamos por tu Adenda!",
	},
]

const STORAGE_PREFIX = "adenda:onboarding:v1:"

export function reiniciarTourBienvenida(userId: string) {
	try {
		localStorage.removeItem(`${STORAGE_PREFIX}${userId}`)
	} catch {
		// Ignore storage restrictions
	}
}

interface RectSpotlight {
	top: number
	left: number
	width: number
	height: number
}

export function TourBienvenida({ userId }: { userId: string }) {
	const storageKey = `${STORAGE_PREFIX}${userId}`
	const [abierto, setAbierto] = useState(() => {
		try {
			return localStorage.getItem(storageKey) !== "done"
		} catch {
			return false
		}
	})
	const [indice, setIndice] = useState(0)
	const [rect, setRect] = useState<RectSpotlight | null>(null)

	const paso = PASOS_TOUR[indice] ?? PASOS_TOUR[0]

	const cerrar = useCallback(() => {
		try {
			localStorage.setItem(storageKey, "done")
		} catch {
			// Ignore storage restrictions
		}
		setAbierto(false)
	}, [storageKey])

	useEffect(() => {
		if (!abierto) return

		const medir = () => {
			if (!paso.objetivo) {
				setRect(null)
				return
			}
			const el = document.querySelector<HTMLElement>(
				`[data-tour="${paso.objetivo}"]`,
			)
			if (!el) {
				setRect(null)
				return
			}
			const r = el.getBoundingClientRect()
			const pad = 8
			setRect({
				top: Math.max(8, r.top - pad),
				left: Math.max(8, r.left - pad),
				width: Math.min(window.innerWidth - 16, r.width + pad * 2),
				height: Math.min(window.innerHeight - 16, r.height + pad * 2),
			})
		}

		if (paso.objetivo) {
			const el = document.querySelector<HTMLElement>(
				`[data-tour="${paso.objetivo}"]`,
			)
			el?.scrollIntoView({ behavior: "smooth", block: "center" })
		}

		const frame = requestAnimationFrame(medir)
		const timer = window.setTimeout(medir, 280)
		window.addEventListener("resize", medir)
		window.addEventListener("scroll", medir, true)

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") cerrar()
		}
		window.addEventListener("keydown", onKeyDown)

		return () => {
			cancelAnimationFrame(frame)
			window.clearTimeout(timer)
			window.removeEventListener("resize", medir)
			window.removeEventListener("scroll", medir, true)
			window.removeEventListener("keydown", onKeyDown)
		}
	}, [abierto, paso.objetivo, cerrar])

	if (!abierto) return null

	const esUltimo = indice === PASOS_TOUR.length - 1

	// Place dialog cleanly below or above spotlight without overlapping it
	const posicionDialogo = (() => {
		if (!rect) return null
		const espacioAbajo = window.innerHeight - (rect.top + rect.height)
		const espacioArriba = rect.top
		const anchoCard = Math.min(440, window.innerWidth - 32)
		const left = Math.min(
			Math.max(16, rect.left + rect.width / 2 - anchoCard / 2),
			window.innerWidth - anchoCard - 16,
		)
		if (espacioAbajo >= 250) {
			return { top: rect.top + rect.height + 16, left, width: anchoCard }
		}
		if (espacioArriba >= 250) {
			return {
				bottom: window.innerHeight - rect.top + 16,
				left,
				width: anchoCard,
			}
		}
		return null
	})()

	return (
		<div
			className="fixed inset-0 z-[200]"
			role="dialog"
			aria-modal="true"
			aria-labelledby="tour-bienvenida-titulo"
		>
			{rect ? (
				<div
					aria-hidden="true"
					className="pointer-events-none fixed border-2 border-accion transition-all duration-300"
					style={{
						top: rect.top,
						left: rect.left,
						width: rect.width,
						height: rect.height,
						boxShadow: "0 0 0 9999px rgba(11, 13, 11, 0.62)",
					}}
				/>
			) : (
				<div
					aria-hidden="true"
					className="fixed inset-0 bg-navegacion/65"
					onClick={cerrar}
				/>
			)}

			<div
				className={`fixed grid gap-4 bg-navegacion p-6 text-texto-inverso shadow-2xl sm:p-7 ${
					posicionDialogo
						? ""
						: "top-1/2 left-1/2 w-[min(460px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2"
				}`}
				style={posicionDialogo ?? undefined}
			>
				<div className="flex items-center justify-between gap-3">
					<span className="font-etiqueta text-[11px] tracking-[0.14em] text-accion uppercase">
						{paso.kicker}
					</span>
					<button
						type="button"
						onClick={cerrar}
						className="cursor-pointer border-0 bg-transparent p-0 font-etiqueta text-[11px] text-texto-inverso-suave hover:text-texto-inverso"
					>
						Omitir
					</button>
				</div>

				<div key={indice} className="adenda-entrar grid gap-2">
					<h2
						id="tour-bienvenida-titulo"
						className="m-0 font-marca text-xl leading-snug font-normal text-texto-inverso sm:text-2xl"
					>
						{paso.titulo}
					</h2>
					<p className="m-0 text-sm leading-relaxed text-texto-inverso-suave">
						{paso.descripcion}
					</p>
				</div>

				<div className="flex flex-wrap items-center justify-between gap-3 pt-2">
					<div className="flex items-center gap-1.5" aria-hidden="true">
						{PASOS_TOUR.map((item, i) => (
							<span
								key={item.kicker}
								className={`h-1 transition-all duration-200 ${
									i === indice
										? "w-7 bg-accion"
										: i < indice
											? "w-4 bg-verde-ir"
											: "w-4 bg-texto-inverso/20"
								}`}
							/>
						))}
					</div>

					<div className="flex items-center gap-2">
						{indice > 0 && (
							<button
								type="button"
								onClick={() => setIndice((i) => Math.max(0, i - 1))}
								className="min-h-10 cursor-pointer border-0 bg-panel px-3.5 py-2 text-xs font-normal text-texto-inverso hover:bg-texto-inverso/15"
							>
								Atrás
							</button>
						)}
						<button
							type="button"
							className={botonPrimario}
							onClick={() => {
								if (esUltimo) cerrar()
								else setIndice((i) => i + 1)
							}}
						>
							{paso.cta ?? "Siguiente →"}
						</button>
					</div>
				</div>
			</div>
		</div>
	)
}
