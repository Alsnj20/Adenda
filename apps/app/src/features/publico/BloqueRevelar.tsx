import { type ReactNode, useEffect, useRef, useState } from "react"

function soportaScrollDrivenNativo(): boolean {
	if (typeof CSS === "undefined" || typeof CSS.supports !== "function") {
		return false
	}
	return CSS.supports(
		"(animation-timeline: view()) and (animation-range: entry)",
	)
}

function prefiereMovimientoReducido(): boolean {
	if (typeof window === "undefined") return true
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function BloqueRevelar({
	children,
	className = "",
	retrasoMs = 0,
}: {
	children: ReactNode
	className?: string
	retrasoMs?: number
}) {
	const ref = useRef<HTMLDivElement>(null)
	const nativo = soportaScrollDrivenNativo()
	const [visible, setVisible] = useState(
		() => nativo || prefiereMovimientoReducido(),
	)

	useEffect(() => {
		if (nativo || prefiereMovimientoReducido()) return
		const el = ref.current
		if (!el || typeof IntersectionObserver === "undefined") {
			setVisible(true)
			return
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					setVisible(true)
					observer.disconnect()
				}
			},
			{ threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
		)
		observer.observe(el)
		return () => observer.disconnect()
	}, [nativo])

	if (nativo) {
		return <div className={`adenda-revelar ${className}`}>{children}</div>
	}

	return (
		<div
			ref={ref}
			className={`transition-[opacity,translate] duration-500 ease-out motion-reduce:transition-none ${
				visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
			} ${className}`}
			style={retrasoMs ? { transitionDelay: `${retrasoMs}ms` } : undefined}
		>
			{children}
		</div>
	)
}
