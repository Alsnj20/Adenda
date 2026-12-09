import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { TextoAnimado } from "./TextoAnimado"

const TITULO_CTA = "Contrata sin miedo. Cobra sin pelear."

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
				className="m-0 font-marca text-[clamp(1.75rem,3.5vw,2.75rem)] leading-[1.12] font-semibold"
			>
				{visible ? (
					<TextoAnimado texto={TITULO_CTA} pasoMs={24} inicioMs={40} />
				) : (
					<span className="opacity-0">{TITULO_CTA}</span>
				)}
			</h3>
			<div className="flex flex-wrap items-center justify-center gap-3">
				<Link
					to="/registro"
					className="inline-flex min-h-12 items-center justify-center bg-navegacion px-7 py-3 text-sm font-semibold text-texto-inverso no-underline transition-transform duration-150 hover:-translate-y-0.5 hover:bg-panel"
				>
					{roomWorkflow ? "Entrar a Adenda →" : "Quiero contratar →"}
				</Link>
				{roomWorkflow ? (
					<a
						href="#como-funciona"
						className="inline-flex min-h-12 items-center justify-center border border-solid border-navegacion/25 px-7 py-3 text-sm font-semibold text-navegacion no-underline transition-transform duration-150 hover:-translate-y-0.5"
					>
						Cómo funciona
					</a>
				) : (
					<Link
						to="/overview"
						className="inline-flex min-h-12 items-center justify-center border border-solid border-navegacion/25 px-7 py-3 text-sm font-semibold text-navegacion no-underline transition-transform duration-150 hover:-translate-y-0.5"
					>
						Quiero cobrar como proveedor →
					</Link>
				)}
			</div>
			<span className="font-etiqueta text-[11px] font-semibold tracking-wider uppercase">
				{roomWorkflow
					? "Entra con tu correo"
					: "Fondos asegurados en bóveda Bell · Seguro de cobro incluido"}
			</span>
		</div>
	)
}
