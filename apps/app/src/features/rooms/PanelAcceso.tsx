import { Link } from "react-router-dom"
import { LogoAdenda } from "../../components/LogoAdenda"
import { TextoAnimado } from "../publico/TextoAnimado"

const roles = [
	{
		nombre: "Empresa",
		descripcion: "Crea proyectos y coordina las entregas.",
		color: "text-accion",
	},
	{
		nombre: "Cliente",
		descripcion: "Aprueba el alcance y fondea el proyecto.",
		color: "text-uva",
	},
	{
		nombre: "Proveedor",
		descripcion: "Envía sus entregables y sigue sus cobros.",
		color: "text-aqua",
	},
]

const garantias = [
	"Sin Excel: todo queda en una transacción",
	"Atómico: o firman todos o no se mueve nada",
	"En 5 segundos: del clic al fondeo",
]

export function PanelAcceso({
	invitacion,
	pasoCodigo = false,
}: {
	invitacion: boolean
	pasoCodigo?: boolean
}) {
	const mostrarRoles = pasoCodigo || invitacion

	return (
		<aside className="adenda-grid-sutil flex flex-col justify-between gap-10 bg-navegacion px-6 py-8 text-texto-inverso sm:px-10 md:min-h-dvh md:px-10 md:py-10 lg:px-12">
			<div className="flex items-center justify-between gap-4">
				<Link
					to="/"
					className="inline-flex items-center gap-2.5 font-marca text-xl font-normal text-texto-inverso no-underline hover:text-accion focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accion"
				>
					<LogoAdenda className="h-8" />
					<span>Adenda</span>
				</Link>
				<Link
					to="/"
					className="font-etiqueta text-xs text-texto-inverso-suave no-underline hover:text-texto-inverso"
				>
					← Inicio
				</Link>
			</div>

			<div className="grid max-w-md items-center md:my-auto [&>*]:col-start-1 [&>*]:row-start-1">
				<div
					aria-hidden={mostrarRoles}
					className={`grid gap-5 transition-all duration-500 ease-out motion-reduce:transition-none ${
						mostrarRoles
							? "pointer-events-none -translate-y-3 opacity-0"
							: "translate-y-0 opacity-100"
					}`}
				>
					<span className="adenda-entrar inline-flex w-fit items-center gap-2 font-etiqueta text-[11px] tracking-[0.14em] text-accion uppercase">
						<span
							aria-hidden="true"
							className="adenda-pulso-vivo size-1.5 rounded-full bg-accion"
						/>
						Acceso seguro
					</span>
					<h2
						aria-label="Tu plata, respaldada por firmas."
						className="m-0 font-marca text-3xl leading-[1.12] font-normal text-texto-inverso sm:text-4xl lg:text-[2.6rem]"
					>
						<TextoAnimado
							texto="Tu plata, respaldada por firmas."
							pasoMs={22}
							inicioMs={60}
						/>
					</h2>
					<ul className="adenda-entrar-2 m-0 mt-1 grid list-none gap-3 p-0 text-sm text-texto-inverso/85 sm:text-[15px]">
						{garantias.map((linea) => (
							<li key={linea} className="flex items-start gap-2.5">
								<span aria-hidden="true" className="font-etiqueta text-accion">
									✓
								</span>
								<span>{linea}</span>
							</li>
						))}
					</ul>
					<span className="pt-2 font-etiqueta text-xs tracking-[0.14em] text-accion uppercase">
						1 TX · 4 FIRMAS
					</span>
				</div>

				<div
					aria-hidden={!mostrarRoles}
					className={`grid gap-6 transition-all duration-500 ease-out motion-reduce:transition-none ${
						mostrarRoles
							? "translate-y-0 opacity-100"
							: "pointer-events-none translate-y-3 opacity-0"
					}`}
				>
					<span className="font-etiqueta text-[11px] tracking-[0.14em] text-accion uppercase">
						{invitacion ? "Invitación activa" : "Tu espacio en Adenda"}
					</span>
					<h2 className="m-0 font-marca text-2xl leading-[1.15] font-normal text-texto-inverso sm:text-3xl lg:text-[2.45rem]">
						{invitacion
							? "Te invitaron a colaborar."
							: "Acuerdos, entregas y pagos en un solo lugar."}
					</h2>

					{!invitacion && (
						<dl className="m-0 divide-y divide-texto-inverso/12 border-0 border-y border-solid border-texto-inverso/12">
							{roles.map(({ nombre, descripcion, color }) => (
								<div
									key={nombre}
									className="grid grid-cols-[5.5rem_1fr] items-baseline gap-3 py-3"
								>
									<dt className={`text-sm font-medium ${color}`}>{nombre}</dt>
									<dd className="m-0 text-sm text-texto-inverso-suave">
										{descripcion}
									</dd>
								</div>
							))}
						</dl>
					)}
				</div>
			</div>

			{!invitacion && (
				<div className="flex items-center gap-2" aria-hidden="true">
					<span
						className={`h-0.5 transition-all duration-300 ${
							!mostrarRoles ? "w-8 bg-accion" : "w-4 bg-texto-inverso/20"
						}`}
					/>
					<span
						className={`h-0.5 transition-all duration-300 ${
							mostrarRoles ? "w-8 bg-accion" : "w-4 bg-texto-inverso/20"
						}`}
					/>
				</div>
			)}
		</aside>
	)
}
