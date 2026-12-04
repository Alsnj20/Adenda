import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { TextoAnimado } from "./TextoAnimado"

const TITULO_CTA = "Mira el dinero antes de mover un dedo."

export function CtaFinalLanding({
	roomWorkflow = false,
}: {
	roomWorkflow?: boolean
}) {
	const ref = useRef<HTMLDivElement>(null)
	const [visible, setVisible] = useState(() => {
		if (typeof window === "undefined") return true
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches
	})

	useEffect(() => {
		if (visible) return
		const el = ref.current
		if (!el || typeof IntersectionObserver === "undefined") return
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					setVisible(true)
					observer.disconnect()
				}
			},
			{ threshold: 0.35 },
		)
		observer.observe(el)
		return () => observer.disconnect()
	}, [visible])

	return (
		<div
			ref={ref}
			className="mt-4 grid justify-items-center gap-4 bg-accion px-6 py-14 text-center text-accion-texto"
		>
			<h3
				aria-label={TITULO_CTA}
				className="m-0 font-marca text-[clamp(1.75rem,3.5vw,2.75rem)] leading-[1.12] font-normal"
			>
				{visible ? (
					<TextoAnimado texto={TITULO_CTA} pasoMs={24} inicioMs={40} />
				) : (
					<span className="opacity-0">{TITULO_CTA}</span>
				)}
			</h3>
			<Link
				to={roomWorkflow ? "/auth" : "/overview"}
				className="inline-flex min-h-12 items-center justify-center bg-navegacion px-7 py-3 text-sm font-normal text-texto-inverso no-underline transition-transform duration-150 hover:-translate-y-0.5 hover:bg-panel"
			>
				{roomWorkflow ? "Entrar a Adenda →" : "Abrir demo →"}
			</Link>
			<span className="font-etiqueta text-[11px] tracking-wider uppercase">
				{roomWorkflow ? "Entra con tu correo" : "Sin wallet para mirar"}
			</span>
		</div>
	)
}
