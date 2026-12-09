import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { ROLES_PERSPECTIVA, type RolPerspectiva } from "./modelo"
import { usePerspectiva } from "./usePerspectiva"

const ORDEN_ROLES: RolPerspectiva[] = ["empresa", "cliente", "subcontratista"]

export function SwitchPerspectiva({ alCambiar }: { alCambiar?: () => void }) {
	const navegar = useNavigate()
	const { rol, cambiarRol, perfil } = usePerspectiva()
	const [abierto, setAbierto] = useState(false)

	const nombre = perfil.nombre || "Equipo Adenda"
	const iniciales =
		nombre
			.split(/\s+/)
			.slice(0, 2)
			.map((p) => p[0]?.toUpperCase() ?? "")
			.join("") || "AD"

	function seleccionar(nuevo: RolPerspectiva) {
		cambiarRol(nuevo)
		setAbierto(false)
		alCambiar?.()
		void navegar(ROLES_PERSPECTIVA[nuevo].rutaInicio)
	}

	return (
		<div className="grid gap-1.5">
			<button
				type="button"
				aria-expanded={abierto}
				onClick={() => setAbierto((v) => !v)}
				className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-2.5 rounded-control border border-solid border-transparent bg-transparent px-2 py-2 text-left text-texto-inverso hover:bg-panel"
				title="Cambiar vista por rol"
			>
				<span className="flex min-w-0 items-center gap-2.5">
					<span className="grid size-8 shrink-0 place-items-center rounded-full bg-accion font-etiqueta text-xs font-bold text-accion-texto">
						{iniciales}
					</span>
					<span className="grid min-w-0">
						<span className="truncate text-sm font-semibold text-texto-inverso">
							{nombre}
						</span>
						<span className="truncate text-xs text-texto-inverso-suave">
							{ROLES_PERSPECTIVA[rol].etiqueta}
						</span>
					</span>
				</span>
				<span
					className="shrink-0 font-etiqueta text-[10px] text-texto-inverso-suave"
					aria-hidden="true"
				>
					{abierto ? "▲" : "▼"}
				</span>
			</button>

			{abierto && (
				<div
					className="grid gap-1 rounded-control border border-solid border-texto-inverso/15 bg-panel p-1.5"
					role="group"
					aria-label="Cambiar vista por rol"
				>
					{ORDEN_ROLES.map((clave) => {
						const activo = rol === clave
						const info = ROLES_PERSPECTIVA[clave]
						return (
							<button
								key={clave}
								type="button"
								aria-pressed={activo}
								onClick={() => seleccionar(clave)}
								className={`flex min-h-9 cursor-pointer items-center justify-between rounded-control border px-2.5 py-1.5 text-left text-xs font-semibold ${
									activo
										? "border-transparent bg-accion text-accion-texto"
										: "border-transparent bg-transparent text-texto-inverso-suave hover:bg-navegacion hover:text-texto-inverso"
								}`}
							>
								<span>{info.etiqueta}</span>
								<span className="font-etiqueta text-[10px] opacity-80">
									{info.descripcion}
								</span>
							</button>
						)
					})}
				</div>
			)}
		</div>
	)
}
