import { type ReactNode } from "react"
import { panel } from "../../styles/controles"

export function TarjetaIntegrante({
	nombre,
	detalle,
	rol,
	children,
}: {
	nombre: string
	detalle?: string
	rol: string
	children?: ReactNode
}) {
	const iniciales = nombre
		.split(/\s+/)
		.slice(0, 2)
		.map((parte) => parte[0]?.toUpperCase() ?? "")
		.join("")
	return (
		<article
			className={`${panel} flex h-full min-w-0 flex-col justify-between gap-4`}
		>
			<header className="flex flex-wrap items-start justify-between gap-3">
				<div className="flex min-w-0 items-center gap-3">
					<span
						aria-hidden="true"
						className="grid size-10 shrink-0 place-items-center rounded-control bg-navegacion font-etiqueta text-xs font-bold text-accion"
					>
						{iniciales || "AD"}
					</span>
					<div className="min-w-0">
						<h2 className="m-0 font-marca text-base font-bold wrap-anywhere">
							{nombre}
						</h2>
						{detalle && (
							<p className="m-0 font-etiqueta text-xs wrap-anywhere text-texto-secundario">
								{detalle}
							</p>
						)}
					</div>
				</div>
				<span className="rounded-control border border-borde bg-fondo px-2 py-0.5 text-xs font-semibold text-texto-secundario">
					{rol}
				</span>
			</header>
			{children}
		</article>
	)
}
