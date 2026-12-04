type Paso = { numero: number; etiqueta: string }

const PASOS: readonly Paso[] = [
	{ numero: 1, etiqueta: "Parámetros" },
	{ numero: 2, etiqueta: "Entregables" },
	{ numero: 3, etiqueta: "Bóveda Genesis Bell" },
]

interface Props {
	pasoActual: number
	pasos?: readonly Paso[]
	pasosCompletados?: readonly number[]
	alCambiarPaso?: (paso: number) => void
	lateral?: boolean
}

export function PasosCreacion({
	pasoActual,
	pasos = PASOS,
	pasosCompletados,
	alCambiarPaso,
	lateral = false,
}: Props) {
	return (
		<nav className="min-w-0" aria-label="Pasos de configuración">
			<ol
				className={`m-0 list-none gap-2 p-0 ${lateral ? "grid grid-cols-2 lg:grid-cols-1" : "flex flex-wrap"}`}
			>
				{pasos.map((paso) => {
					const activo = paso.numero === pasoActual
					const completo =
						pasosCompletados?.includes(paso.numero) ?? paso.numero < pasoActual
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

					const clase = lateral
						? `flex min-h-14 w-full items-center gap-2 rounded-control border px-2.5 py-2 text-start text-xs font-semibold sm:text-sm ${activo ? "border-accion bg-accion text-accion-texto" : "border-texto-inverso/15 bg-panel text-texto-inverso hover:bg-texto-inverso/10"}`
						: `inline-flex min-h-9 items-center gap-2 rounded-control border px-3 py-1 text-sm ${itemClase}`
					const numero = lateral
						? activo
							? "bg-navegacion text-accion"
							: "bg-panel text-texto-inverso-suave"
						: numClase
					const contenido = (
						<>
							<span
								className={`inline-flex size-5 shrink-0 items-center justify-center font-etiqueta text-xs font-medium ${numero}`}
								aria-hidden="true"
							>
								{completo ? "✓" : paso.numero}
							</span>
							<span className={lateral ? "min-w-0 wrap-anywhere" : undefined}>
								{paso.etiqueta}
								{completo && (
									<span className={alCambiarPaso ? "sr-only" : undefined}>
										{" "}
										(completado)
									</span>
								)}
							</span>
						</>
					)
					return (
						<li key={paso.numero}>
							{alCambiarPaso ? (
								<button
									type="button"
									className={`${clase} min-h-11 cursor-pointer`}
									aria-current={activo ? "step" : undefined}
									onClick={() => alCambiarPaso(paso.numero)}
								>
									{contenido}
								</button>
							) : (
								<span
									className={clase}
									aria-current={activo ? "step" : undefined}
								>
									{contenido}
								</span>
							)}
						</li>
					)
				})}
			</ol>
		</nav>
	)
}
