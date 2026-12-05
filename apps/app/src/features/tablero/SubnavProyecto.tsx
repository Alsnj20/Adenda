import { Link } from "react-router-dom"
import {
	botonPrimario,
	botonSecundario,
	enlaceAccion,
} from "../../styles/controles"

export function SubnavProyecto({
	pid,
	actual,
}: {
	pid: bigint
	actual: "tablero" | "dinero" | "hitos"
}) {
	const base = `/p/${pid.toString()}`
	return (
		<div className="flex flex-wrap items-center justify-between gap-2">
			<Link
				to={actual === "tablero" ? "/proyectos" : base}
				className={`${enlaceAccion} text-texto-secundario`}
			>
				← {actual === "tablero" ? "Proyectos" : "Volver al tablero"}
			</Link>
			<nav className="flex flex-wrap gap-1.5" aria-label="Vistas del proyecto">
				<Link
					to={base}
					className={actual === "tablero" ? botonPrimario : botonSecundario}
				>
					Tablero
				</Link>
				<Link
					to={`${base}/dinero`}
					className={actual === "dinero" ? botonPrimario : botonSecundario}
				>
					Dinero
				</Link>
				<Link
					to={`${base}/hitos`}
					className={actual === "hitos" ? botonPrimario : botonSecundario}
				>
					Hitos
				</Link>
			</nav>
		</div>
	)
}
