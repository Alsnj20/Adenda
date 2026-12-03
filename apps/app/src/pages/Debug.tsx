import { labPrefix } from "@stellar-scaffold/app-lib"
import { Link } from "react-router-dom"
import { botonPrimario, botonSecundario, panel } from "../styles/controles"

export default function Debug() {
	return (
		<div className="grid gap-6 text-texto">
			<header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
				<div>
					<h1 className="m-0 font-marca text-[clamp(2rem,4vw,2.625rem)] leading-tight font-medium">
						Explorador de contratos
					</h1>
					<p className="mt-2 mb-0 text-[0.9375rem] text-texto-secundario">
						Herramienta de inspección técnica de contratos y transacciones en
						Stellar.
					</p>
				</div>
				<div className="flex shrink-0 flex-wrap items-center gap-2">
					<Link to="/proyectos" className={botonSecundario}>
						Volver a proyectos
					</Link>
				</div>
			</header>

			<section
				className={`${panel} grid max-w-2xl gap-4 md:p-6`}
				aria-labelledby="debug-estado-titulo"
			>
				<div>
					<p className="m-0 font-etiqueta text-[0.6875rem] tracking-wide text-texto-secundario uppercase">
						Extensión en migración
					</p>
					<h2
						id="debug-estado-titulo"
						className="mt-1 mb-0 font-marca text-xl font-bold text-texto"
					>
						Inspecciona transacciones en Stellar Lab
					</h2>
				</div>
				<p className="m-0 text-sm leading-relaxed text-texto-secundario">
					El explorador integrado de contratos está migrando a una extensión
					independiente de Stellar Scaffold. Mientras tanto, puedes revisar
					invocaciones, XDR y eventos directamente en Stellar Lab.
				</p>
				<div className="flex flex-wrap gap-2 pt-1">
					<a
						href={labPrefix()}
						target="_blank"
						rel="noreferrer"
						className={botonPrimario}
					>
						Abrir Stellar Lab ↗
					</a>
					<Link to="/setup" className={botonSecundario}>
						Ir a Nuevo proyecto
					</Link>
				</div>
			</section>
		</div>
	)
}
