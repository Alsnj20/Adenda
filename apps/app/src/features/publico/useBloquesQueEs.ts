import { useCallback, useEffect, useRef, useState } from "react"
import { BLOQUES_QUE_ES } from "./datosQueEs"

function prefiereMovimientoReducido() {
	return (
		typeof window !== "undefined" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	)
}

function alturaCabecera() {
	return (
		document.querySelector("body header")?.getBoundingClientRect().height ?? 0
	)
}

function posicionCentrada(
	articulo: HTMLElement,
	contenido: HTMLElement,
	encabezado: HTMLElement,
) {
	const cabecera = alturaCabecera()
	const espacio = window.innerHeight - cabecera
	const altura = encabezado.offsetHeight + contenido.scrollHeight
	const margen = Math.max(12, (espacio - altura) / 2)
	return (
		articulo.getBoundingClientRect().top + window.scrollY - cabecera - margen
	)
}

export function useBloquesQueEs() {
	const articulos = useRef<Array<HTMLElement | null>>([])
	const contenidos = useRef<Array<HTMLDivElement | null>>([])
	const encabezados = useRef<Array<HTMLButtonElement | null>>([])
	const bloqueoHasta = useRef(0)
	const [activo, setActivo] = useState(0)
	const [abiertos, setAbiertos] = useState(() =>
		prefiereMovimientoReducido()
			? BLOQUES_QUE_ES.map((_, indice) => indice)
			: [0],
	)

	const abrir = useCallback((indice: number) => {
		setActivo(indice)
		setAbiertos((previos) =>
			previos.includes(indice) ? previos : [...previos, indice],
		)
	}, [])

	function irABloque(indice: number) {
		const articulo = articulos.current[indice]
		const contenido = contenidos.current[indice]
		const encabezado = encabezados.current[indice]
		if (!articulo || !contenido || !encabezado) return

		bloqueoHasta.current = performance.now() + 1000
		// Mide el contenido completo antes de iniciar la expansion.
		const top = posicionCentrada(articulo, contenido, encabezado)
		abrir(indice)
		window.scrollTo({
			top,
			behavior: prefiereMovimientoReducido() ? "instant" : "smooth",
		})
	}

	useEffect(() => {
		if (
			prefiereMovimientoReducido() ||
			abiertos.length === BLOQUES_QUE_ES.length
		)
			return
		let frameId = 0

		function actualizar() {
			frameId = 0
			if (performance.now() < bloqueoHasta.current) return

			const cabecera = alturaCabecera()
			const umbral = cabecera + (window.innerHeight - cabecera) * 0.78
			const siguiente = articulos.current.findIndex((articulo, indice) => {
				if (!articulo || abiertos.includes(indice)) return false
				const rect = articulo.getBoundingClientRect()
				return rect.top <= umbral && rect.bottom > cabecera
			})
			if (siguiente >= 0) abrir(siguiente)
		}

		function alScroll() {
			if (!frameId) frameId = requestAnimationFrame(actualizar)
		}

		function liberarBloqueo() {
			bloqueoHasta.current = 0
		}

		window.addEventListener("scroll", alScroll, { passive: true })
		window.addEventListener("resize", alScroll, { passive: true })
		window.addEventListener("wheel", liberarBloqueo, { passive: true })
		window.addEventListener("touchstart", liberarBloqueo, { passive: true })

		return () => {
			window.removeEventListener("scroll", alScroll)
			window.removeEventListener("resize", alScroll)
			window.removeEventListener("wheel", liberarBloqueo)
			window.removeEventListener("touchstart", liberarBloqueo)
			if (frameId) cancelAnimationFrame(frameId)
		}
	}, [abiertos, abrir])

	return { activo, abiertos, articulos, contenidos, encabezados, irABloque }
}
