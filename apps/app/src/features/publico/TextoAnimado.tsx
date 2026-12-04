import { type CSSProperties } from "react"

export function TextoAnimado({
	texto,
	pasoMs = 22,
	inicioMs = 60,
}: {
	texto: string
	pasoMs?: number
	inicioMs?: number
}) {
	const palabras = texto.split(" ")
	let cursor = 0

	return (
		<span aria-hidden="true">
			{palabras.map((palabra, indicePalabra) => {
				const letras = [...palabra]
				const elemento = (
					<span
						key={`${palabra}-${indicePalabra}`}
						className="inline-block whitespace-nowrap"
					>
						{letras.map((letra, indiceLetra) => {
							const delay = inicioMs + cursor * pasoMs
							cursor += 1
							return (
								<span
									key={indiceLetra}
									className="adenda-letra"
									style={{ "--letra-delay": `${delay}ms` } as CSSProperties}
								>
									{letra}
								</span>
							)
						})}
					</span>
				)
				cursor += 1
				return (
					<span key={`w-${indicePalabra}`}>
						{elemento}
						{indicePalabra < palabras.length - 1 ? " " : ""}
					</span>
				)
			})}
		</span>
	)
}
