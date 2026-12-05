import { Link } from "react-router-dom"
import { LogoAdenda } from "../../components/LogoAdenda"
import { TextoAnimado } from "../publico/TextoAnimado"

const roles = [
	{
		numero: "01",
		nombre: "Empresa",
		accion: "Crea y coordina",
		descripcion: "Estructura entregables, adendas y liberaciones en lote.",
		borde: "border-s-accion",
		colorTitulo: "text-accion",
	},
	{
		numero: "02",
		nombre: "Cliente",
		accion: "Aprueba y fondea",
		descripcion: "Respalda el alcance en bóveda y autoriza cada hito.",
		borde: "border-s-rosa",
		colorTitulo: "text-rosa",
	},
	{
		numero: "03",
		nombre: "Proveedor",
		accion: "Entrega y cobra",
		descripcion: "Sube evidencia verificable y recibe su pago atómico.",
		borde: "border-s-aqua",
		colorTitulo: "text-aqua",
	},
] as const

const garantias = [
	"Acuerdos y cambios en un solo lugar",
	"Cada adenda requiere las firmas correspondientes",
	"Conecta tu wallet cuando vayas a firmar",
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
		<aside className="adenda-grid-sutil flex flex-col justify-between gap-10 bg-navegacion px-4 py-4 text-texto-inverso sm:px-8 md:min-h-dvh md:px-12 md:py-10 lg:px-16">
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
					className="inline-flex min-h-11 items-center gap-1.5 font-etiqueta text-xs text-texto-inverso-suave no-underline hover:text-texto-inverso"
				>
					<span aria-hidden="true">←</span> Volver a Adenda
				</Link>
			</div>

			<div className="hidden max-w-xl items-center md:my-auto md:grid [&>*]:col-start-1 [&>*]:row-start-1">
				<div
					aria-hidden={mostrarRoles}
					className={`grid gap-6 transition-all duration-500 ease-out motion-reduce:transition-none ${
						mostrarRoles
							? "pointer-events-none -translate-y-3 opacity-0"
							: "translate-y-0 opacity-100"
					}`}
				>
					<span className="adenda-entrar inline-flex w-fit items-center gap-2 border border-solid border-accion/30 bg-accion/10 px-3 py-1 font-etiqueta text-[11px] tracking-[0.14em] text-accion uppercase">
						<span
							aria-hidden="true"
							className="adenda-pulso-vivo size-1.5 rounded-full bg-accion"
						/>
						Acceso seguro
					</span>
					<h2
						aria-label="Tu plata, respaldada por firmas."
						className="m-0 font-marca text-3xl leading-[1.06] font-normal text-texto-inverso sm:text-4xl lg:text-[3.2rem]"
					>
						<TextoAnimado
							texto="Tu plata, respaldada por firmas."
							pasoMs={22}
							inicioMs={60}
						/>
					</h2>
					<ul className="adenda-entrar-2 m-0 mt-1 grid list-none gap-3 p-0 text-sm text-texto-inverso/85 sm:text-base">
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
						FIRMAS REQUERIDAS · STELLAR TESTNET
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
					<div className="grid gap-3">
						<span className="inline-flex w-fit items-center gap-2 border border-solid border-accion/30 bg-accion/10 px-3 py-1 font-etiqueta text-[11px] tracking-[0.14em] text-accion uppercase">
							<span
								aria-hidden="true"
								className="adenda-pulso-vivo size-1.5 rounded-full bg-accion"
							/>
							{invitacion ? "Invitación activa" : "Tu espacio en Adenda"}
						</span>
						<h2 className="m-0 font-marca text-2xl leading-[1.1] font-normal text-texto-inverso sm:text-3xl lg:text-[2.65rem]">
							{invitacion
								? "Te invitaron a colaborar."
								: "Acuerdos, entregas y pagos en un solo lugar."}
						</h2>
					</div>

					{!invitacion && (
						<div className="grid gap-3">
							{roles.map((rol, idx) => (
								<div
									key={rol.nombre}
									style={{ animationDelay: `${idx * 90}ms` }}
									className={`grid gap-2 border-0 border-s-4 border-solid bg-panel px-5 py-4 ${rol.borde} ${
										mostrarRoles ? "adenda-entrar" : ""
									}`}
								>
									<div className="flex flex-wrap items-baseline justify-between gap-2">
										<h3
											className={`m-0 font-marca text-base font-medium ${rol.colorTitulo}`}
										>
											{rol.numero} · {rol.nombre}
										</h3>
										<span className="font-etiqueta text-[10px] tracking-[0.12em] text-texto-inverso-suave uppercase">
											{rol.accion}
										</span>
									</div>
									<p className="m-0 text-sm leading-relaxed text-texto-inverso/85">
										{rol.descripcion}
									</p>
								</div>
							))}
						</div>
					)}
				</div>
			</div>

			{!invitacion && (
				<div className="hidden items-center gap-2 md:flex" aria-hidden="true">
					<span
						className={`h-1 transition-all duration-300 ${
							!mostrarRoles ? "w-10 bg-accion" : "w-5 bg-texto-inverso/20"
						}`}
					/>
					<span
						className={`h-1 transition-all duration-300 ${
							mostrarRoles ? "w-10 bg-accion" : "w-5 bg-texto-inverso/20"
						}`}
					/>
				</div>
			)}
		</aside>
	)
}
