import { type PasoCreacion } from "./modelo"

const PASOS: Array<{ numero: PasoCreacion; etiqueta: string }> = [
	{ numero: 1, etiqueta: "Parámetros" },
	{ numero: 2, etiqueta: "Entregables" },
	{ numero: 3, etiqueta: "Bóveda Genesis Bell" },
]

interface Props {
	pasoActual: PasoCreacion
}

export function PasosCreacion({ pasoActual }: Props) {
	return (
		<nav className="min-w-0" aria-label="Pasos de configuración">
			<ol className="m-0 flex list-none flex-wrap gap-2 p-0">
				{PASOS.map((paso) => {
					const activo = paso.numero === pasoActual
					const completo = paso.numero < pasoActual
					const itemClase = activo
						? "border-navegacion bg-navegacion font-semibold text-texto-inverso"
						: completo
							? "border-transparent bg-exito-fondo font-semibold text-exito-texto"
							: "border-borde bg-superficie font-medium text-texto-secundario"
					const numClase = activo
						? "bg-accion text-accion-texto"
						: completo
							? "bg-exito-texto text-texto-inverso"
							: "bg-fondo text-texto-secundario"

					return (
						<li
							key={paso.numero}
							className={`inline-flex min-h-9 items-center gap-2 rounded-control border px-3 py-1 text-sm ${itemClase}`}
							aria-current={activo ? "step" : undefined}
						>
							<span
								className={`inline-flex size-5 items-center justify-center rounded-full font-etiqueta text-xs font-semibold ${numClase}`}
								aria-hidden="true"
							>
								{completo ? "✓" : paso.numero}
							</span>
							<span>
								{paso.etiqueta}
								{completo ? " (completado)" : ""}
							</span>
						</li>
					)
				})}
			</ol>
		</nav>
	)
}
