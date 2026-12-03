import { Link } from "react-router-dom"
import { botonPrimario } from "../../styles/controles"

const PASOS = [
	{ numero: "1", titulo: "Conecta", detalle: "Vincula tu wallet en segundos" },
	{ numero: "2", titulo: "Fondea", detalle: "El funder bloquea los fondos" },
	{ numero: "3", titulo: "Firma", detalle: "Cada afectado firma su nodo" },
	{ numero: "4", titulo: "Cobra", detalle: "Con 4/4 firmas se libera el pago" },
] as const

const CAPACIDADES = [
	{
		codigo: "01",
		punto: "bg-uva",
		titulo: "Adendas multiparte",
		detalle: "Cambia monto, plazo o alcance sin rehacer el contrato.",
	},
	{
		codigo: "02",
		punto: "",
		titulo: "Tablero 5s",
		detalle: "Mira el estado real del proyecto en cinco segundos.",
	},
	{
		codigo: "03",
		punto: "bg-aqua",
		titulo: "Pagos en lote",
		detalle: "Libera varios nodos con una sola firma.",
	},
	{
		codigo: "04",
		punto: "",
		titulo: "Reembolso auto",
		detalle: "Si se cancela, el fondeo vuelve solo.",
	},
	{
		codigo: "05",
		punto: "bg-sol",
		titulo: "Conciliación Bell",
		detalle: "Cada peso cuadra con su evento en Stellar.",
	},
	{
		codigo: "06",
		punto: "",
		titulo: "Audit trail",
		detalle: "Historial firmable de cada decisión.",
	},
] as const

const ROLES = [
	{
		numero: "01",
		etiqueta: "CLIENTE",
		titulo: "Cliente",
		colorEtiqueta: "bg-rosa text-accion-texto",
		columnas: [
			{ clave: "FONDEA", valor: "Pone el fondeo" },
			{ clave: "FIRMA", valor: "Aprueba presupuesto" },
			{ clave: "RECIBE", valor: "Reembolso auto" },
		],
	},
	{
		numero: "02",
		etiqueta: "PM",
		titulo: "PM",
		colorEtiqueta: "bg-accion text-accion-texto",
		columnas: [
			{ clave: "PROPONE", valor: "Crea la adenda" },
			{ clave: "SIGUE", valor: "Tablero en 5s" },
			{ clave: "CONVOCA", valor: "Junta firmas" },
		],
	},
	{
		numero: "03",
		etiqueta: "PROVEEDOR",
		titulo: "Proveedor",
		colorEtiqueta: "bg-aqua text-accion-texto",
		columnas: [
			{ clave: "FIRMA", valor: "Acepta alcance" },
			{ clave: "ENTREGA", valor: "Sube evidencia" },
			{ clave: "COBRA", valor: "Al aprobar cobra" },
		],
	},
] as const

const PREGUNTAS = [
	{
		pregunta: "¿Se puede cancelar una adenda?",
		respuesta:
			"Sí: se cancela en contrato y el fondeo no usado vuelve automáticamente.",
	},
	{
		pregunta: "¿Puedo firmar de más por error?",
		respuesta: "No: Bell valida tope y dependencias antes de firmar.",
	},
	{
		pregunta: "¿Qué pasa si hay overfunding?",
		respuesta:
			"El contrato rechaza montos que superen el saldo pendiente del nodo o adenda.",
	},
	{
		pregunta: "¿Quién paga el gas?",
		respuesta:
			"Cada firmante paga su firma; la microcomisión se descuenta solo al liberar.",
	},
	{
		pregunta: "¿Cómo se resuelven disputas?",
		respuesta:
			"Con evidencia en el audit trail y resolución del Árbitro neutral dentro de la ventana de 7 días.",
	},
	{
		pregunta: "¿Necesito wallet para mirar?",
		respuesta:
			"No: el tablero y la demo se miran sin wallet. Solo firmas cuando apruebas.",
	},
	{
		pregunta: "¿Qué pasa si se cancela el proyecto?",
		respuesta:
			"Se cierra mediante cancel_project (2-de-2 o Árbitro) devolviendo el saldo no liberado.",
	},
] as const

export function SeccionesLanding({
	roomWorkflow = false,
}: {
	roomWorkflow?: boolean
}) {
	return (
		<>
			<section
				id="que-es"
				className="flex min-h-[calc(100dvh-69px)] scroll-mt-16 flex-col justify-center bg-fondo-niebla"
				aria-labelledby="titulo-que-es"
			>
				<div className="mx-auto grid w-full max-w-[1200px] gap-10 px-4 py-16 md:px-8">
					<div className="grid grid-cols-1 items-end justify-between gap-6 md:grid-cols-[minmax(0,1fr)_340px]">
						<div className="grid gap-3">
							<span
								className="font-marca text-[5rem] leading-none font-normal text-texto/8 select-none"
								aria-hidden="true"
							>
								01
							</span>
							<span className="w-fit bg-navegacion px-3 py-1 font-etiqueta text-[11px] tracking-wider text-accion uppercase">
								Qué es Adenda
							</span>
							<h2
								id="titulo-que-es"
								className="m-0 font-marca text-[clamp(2rem,1.2rem+2.5vw,3rem)] leading-[1.1] font-normal text-texto"
							>
								El cambio y su plata, en un solo acuerdo
							</h2>
						</div>
						<div className="grid gap-3 text-sm text-texto">
							<p className="m-0 leading-relaxed text-texto">
								Adenda convierte cada cambio del proyecto en un acuerdo firmado
								que se paga solo.
							</p>
							<ul className="m-0 grid list-none gap-2 p-0 font-etiqueta text-xs text-texto">
								<li className="flex items-center gap-2.5">
									<span
										className="size-3 shrink-0 bg-verde-ir"
										aria-hidden="true"
									/>
									Se firma antes de ejecutar
								</li>
								<li className="flex items-center gap-2.5">
									<span
										className="size-3 shrink-0 bg-verde-ir"
										aria-hidden="true"
									/>
									Se paga al cumplir
								</li>
								<li className="flex items-center gap-2.5">
									<span
										className="size-3 shrink-0 bg-verde-ir"
										aria-hidden="true"
									/>
									Se lee en 5 segundos
								</li>
							</ul>
						</div>
					</div>

					<div className="grid grid-cols-1 gap-5 md:grid-cols-3">
						<article className="grid content-start gap-4 border-0 border-t-4 border-solid border-t-rosa bg-superficie-menta p-6">
							<span className="font-etiqueta text-xs text-texto-secundario">
								01
							</span>
							<h3 className="m-0 font-marca text-lg font-normal text-texto">
								El problema: el cambio se pierde en el chat
							</h3>
							<ul className="m-0 grid list-none divide-y divide-borde p-0 text-sm text-texto">
								<li className="flex items-center gap-2.5 py-3">
									<span
										className="size-3 shrink-0 bg-rojo-alto"
										aria-hidden="true"
									/>
									Acuerdos por chat que nadie encuentra
								</li>
								<li className="flex items-center gap-2.5 py-3">
									<span
										className="size-3 shrink-0 bg-rojo-alto"
										aria-hidden="true"
									/>
									Montos en Excel desconectado
								</li>
								<li className="flex items-center gap-2.5 py-3">
									<span
										className="size-3 shrink-0 bg-rojo-alto"
										aria-hidden="true"
									/>
									Peleas por qué se pagó y cuándo
								</li>
							</ul>
						</article>

						<article className="grid content-start gap-4 border-0 border-t-4 border-solid border-t-accion bg-superficie-menta p-6">
							<span className="font-etiqueta text-xs text-texto-secundario">
								02
							</span>
							<h3 className="m-0 font-marca text-lg font-normal text-texto">
								La idea: un acuerdo con N nodos
							</h3>
							<ul className="m-0 grid list-none divide-y divide-borde p-0 text-sm text-texto">
								<li className="flex items-center gap-2.5 py-3">
									<span
										className="size-3 shrink-0 bg-verde-ir"
										aria-hidden="true"
									/>
									N nodos con monto y responsable
								</li>
								<li className="flex items-center gap-2.5 py-3">
									<span
										className="size-3 shrink-0 bg-verde-ir"
										aria-hidden="true"
									/>
									Firman afectados + funder
								</li>
								<li className="flex items-center gap-2.5 py-3">
									<span
										className="size-3 shrink-0 bg-verde-ir"
										aria-hidden="true"
									/>
									Todo o nada: sin firmas no hay pago
								</li>
							</ul>
						</article>

						<article className="grid content-start gap-4 border-0 border-t-4 border-solid border-t-aqua bg-superficie-menta p-6">
							<span className="font-etiqueta text-xs text-texto-secundario">
								03
							</span>
							<h3 className="m-0 font-marca text-lg font-normal text-texto">
								El resultado: se lee en 5 segundos
							</h3>
							<ul className="m-0 grid list-none divide-y divide-borde p-0 text-sm text-texto">
								<li className="flex items-center gap-2.5 py-3">
									<span
										className="size-2.5 shrink-0 rounded-full bg-verde-ir"
										aria-hidden="true"
									/>
									<span className="font-etiqueta text-xs">VERDE</span>
									<span className="text-texto-secundario">cobra</span>
								</li>
								<li className="flex items-center gap-2.5 py-3">
									<span
										className="size-2.5 shrink-0 rounded-full bg-amarillo-espera"
										aria-hidden="true"
									/>
									<span className="font-etiqueta text-xs">AMARILLO</span>
									<span className="text-texto-secundario">espera</span>
								</li>
								<li className="flex items-center gap-2.5 py-3">
									<span
										className="size-2.5 shrink-0 rounded-full bg-rojo-alto"
										aria-hidden="true"
									/>
									<span className="font-etiqueta text-xs">ROJO</span>
									<span className="text-texto-secundario">no trabajes</span>
								</li>
							</ul>
						</article>
					</div>

					<div className="flex justify-center">
						<Link
							to={roomWorkflow ? "/proyectos" : "/overview"}
							className={botonPrimario}
						>
							{roomWorkflow ? "Mis proyectos" : "Ver demo en vivo"}
						</Link>
					</div>
				</div>
			</section>

			<section
				id="como-funciona"
				className="flex min-h-[calc(100dvh-69px)] scroll-mt-16 flex-col justify-center bg-fondo-niebla"
				aria-labelledby="titulo-como-funciona"
			>
				<div className="mx-auto grid w-full max-w-[1200px] gap-10 px-4 py-16 md:px-8">
					<div className="flex flex-wrap items-start justify-between gap-4">
						<div className="grid gap-3">
							<span className="w-fit bg-accion px-3 py-1 font-etiqueta text-[11px] tracking-wider text-accion-texto uppercase">
								Cómo funciona
							</span>
							<h2
								id="titulo-como-funciona"
								className="m-0 font-marca text-[clamp(2rem,1.2rem+2.5vw,3rem)] leading-[1.1] font-normal"
							>
								De la obra al pago en cuatro pasos
							</h2>
						</div>
						<span
							className="font-marca text-[5rem] leading-none font-normal text-texto/8 select-none"
							aria-hidden="true"
						>
							02
						</span>
					</div>

					<div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
						<ol className="m-0 grid list-none gap-6 p-0">
							{PASOS.map((paso) => (
								<li key={paso.numero} className="flex items-start gap-4">
									<span className="grid size-8 shrink-0 place-items-center bg-navegacion font-etiqueta text-xs text-accion">
										{paso.numero}
									</span>
									<div className="grid gap-0.5">
										<h3 className="m-0 font-marca text-lg font-normal text-texto">
											{paso.titulo}
										</h3>
										<p className="m-0 text-sm text-texto-secundario">
											{paso.detalle}
										</p>
									</div>
								</li>
							))}
						</ol>

						<div className="grid gap-3">
							<div className="grid gap-4 bg-navegacion p-6 text-texto-inverso md:p-8">
								<span className="font-etiqueta text-[11px] text-accion">
									FLUJO ATÓMICO · SOROBAN + BELL
								</span>
								<div className="grid grid-cols-2 gap-3 font-etiqueta text-xs">
									<div className="border border-solid border-texto-inverso/15 bg-panel p-4">
										<span className="text-texto-inverso-suave">01 WALLET</span>
										<p className="m-0 mt-1 text-texto-inverso">
										Varial / Wallet de Testnet
										</p>
									</div>
									<div className="border border-solid border-texto-inverso/15 bg-panel p-4">
										<span className="text-texto-inverso-suave">02 BÓVEDA</span>
										<p className="m-0 mt-1 text-accion">W(pid, aid) · USDC</p>
									</div>
									<div className="border border-solid border-texto-inverso/15 bg-panel p-4">
										<span className="text-texto-inverso-suave">
											03 CONSENSO
										</span>
										<p className="m-0 mt-1 text-rosa">Funder + Afectados</p>
									</div>
									<div className="border border-solid border-texto-inverso/15 bg-panel p-4">
										<span className="text-texto-inverso-suave">04 PAGO</span>
										<p className="m-0 mt-1 text-aqua">release_batch · 1 TX</p>
									</div>
								</div>
							</div>
							<p className="m-0 text-center font-etiqueta text-[11px] tracking-wider text-texto-secundario">
								CONECTA → FONDEA → FIRMA → COBRA
							</p>
						</div>
					</div>

					<div className="grid gap-3 bg-navegacion p-6 text-texto-inverso md:p-8">
						<span className="w-fit bg-accion px-2.5 py-0.5 font-etiqueta text-[11px] tracking-wider text-accion-texto uppercase">
							Una adenda, en números
						</span>
						<div className="flex flex-wrap items-baseline gap-8 font-marca text-3xl font-normal">
							<span>+$2,000</span>
							<span>4/4 FIRMAS</span>
							<span>1 TX</span>
							<span>+2 SEM</span>
						</div>
						<p className="m-0 text-xs text-texto-inverso-suave">
							Los nodos no afectados no firman
						</p>
					</div>
				</div>
			</section>

			<section
				className="flex min-h-[calc(100dvh-69px)] flex-col justify-center bg-fondo-niebla"
				aria-labelledby="titulo-capacidades"
			>
				<div className="mx-auto grid w-full max-w-[1200px] gap-8 px-4 py-16 md:px-8">
					<div className="flex flex-wrap items-start justify-between gap-4">
						<div className="grid gap-3">
							<span className="w-fit bg-uva px-3 py-1 font-etiqueta text-[11px] tracking-wider text-accion-texto uppercase">
								Lo que hace
							</span>
							<h2
								id="titulo-capacidades"
								className="m-0 font-marca text-[clamp(2rem,1.2rem+2.5vw,3rem)] leading-[1.1] font-normal"
							>
								Todo lo que un acuerdo necesita, en un solo lugar
							</h2>
						</div>
						<span
							className="font-marca text-[5rem] leading-none font-normal text-texto/8 select-none"
							aria-hidden="true"
						>
							03
						</span>
					</div>

					<div className="grid divide-y divide-borde border-0 border-y border-solid border-borde">
						{CAPACIDADES.map((cap) => (
							<article
								key={cap.codigo}
								className="flex flex-wrap items-center justify-between gap-4 py-5"
							>
								<div className="grid gap-1">
									<h3 className="m-0 flex items-center gap-2 font-marca text-lg font-normal text-texto">
										{cap.punto && (
											<span
												className={`size-2 shrink-0 rounded-full ${cap.punto}`}
												aria-hidden="true"
											/>
										)}
										{cap.titulo}
									</h3>
									<p className="m-0 text-sm text-texto-secundario">
										{cap.detalle}
									</p>
								</div>
								<span className="font-etiqueta text-xs text-texto-secundario">
									{cap.codigo}
								</span>
							</article>
						))}
					</div>
				</div>
			</section>

			<section
				id="roles"
				className="flex min-h-[calc(100dvh-69px)] scroll-mt-16 flex-col justify-center bg-superficie-menta"
				aria-labelledby="titulo-roles"
			>
				<div className="mx-auto grid w-full max-w-[1200px] gap-10 px-4 py-16 md:px-8">
					<div className="flex flex-wrap items-end justify-between gap-4">
						<div className="grid gap-3">
							<span className="w-fit bg-rosa px-3 py-1 font-etiqueta text-[11px] tracking-wider text-accion-texto uppercase">
								Quién eres
							</span>
							<h2
								id="titulo-roles"
								className="m-0 font-marca text-[clamp(2rem,1.2rem+2.5vw,3rem)] leading-[1.1] font-normal"
							>
								Cada rol ve lo suyo
							</h2>
						</div>
						<div className="grid justify-items-end gap-1">
							<span
								className="font-marca text-[5rem] leading-none font-normal text-texto/8 select-none"
								aria-hidden="true"
							>
								04
							</span>
							<span className="text-sm text-texto-secundario">
								Permisos según quién seas.
							</span>
						</div>
					</div>

					<div className="grid divide-y divide-borde">
						{ROLES.map((rol) => (
							<article
								key={rol.numero}
								className="grid grid-cols-1 items-center gap-6 py-8 md:grid-cols-[260px_repeat(3,minmax(0,1fr))]"
							>
								<div className="flex items-center gap-5">
									<span className="font-marca text-4xl font-normal text-texto">
										{rol.numero}
									</span>
									<div className="grid gap-2">
										<span
											className={`w-fit px-2.5 py-1 font-etiqueta text-[11px] uppercase ${rol.colorEtiqueta}`}
										>
											{rol.etiqueta}
										</span>
										<h3 className="m-0 font-marca text-2xl font-normal text-texto">
											{rol.titulo}
										</h3>
									</div>
								</div>

								{rol.columnas.map((col) => (
									<div key={col.clave} className="grid gap-1">
										<span className="font-etiqueta text-[11px] tracking-wider text-texto uppercase">
											{col.clave}
										</span>
										<span className="text-sm text-texto-secundario">
											{col.valor}
										</span>
									</div>
								))}
							</article>
						))}
					</div>
				</div>
			</section>

			<section
				id="faq"
				className="flex min-h-[calc(100dvh-69px)] scroll-mt-16 flex-col justify-center bg-superficie-menta"
				aria-labelledby="titulo-faq"
			>
				<div className="mx-auto grid w-full max-w-[1200px] gap-10 px-4 py-16 md:px-8">
					<div className="grid justify-items-center gap-2 text-center">
						<span className="font-etiqueta text-xs tracking-wider text-texto-secundario uppercase">
							// Preguntas
						</span>
						<h2
							id="titulo-faq"
							className="m-0 font-marca text-[clamp(2rem,1.2rem+2.5vw,3rem)] leading-[1.1] font-normal"
						>
							Preguntas que sí importan
						</h2>
					</div>

					<div className="mx-auto grid w-full max-w-3xl divide-y divide-borde">
						{PREGUNTAS.map((item) => (
							<article key={item.pregunta} className="grid gap-1.5 py-5">
								<h3 className="m-0 font-marca text-base font-normal text-texto">
									{item.pregunta}
								</h3>
								<p className="m-0 text-sm leading-relaxed text-texto-secundario">
									{item.respuesta}
								</p>
							</article>
						))}
					</div>

					<div className="mt-4 grid justify-items-center gap-4 bg-accion px-6 py-14 text-center text-accion-texto">
						<h3 className="m-0 font-marca text-[clamp(1.75rem,3.5vw,2.75rem)] font-normal">
							Mira el dinero antes de mover un dedo.
						</h3>
						<Link
							to={roomWorkflow ? "/proyectos" : "/overview"}
							className="inline-flex min-h-11 items-center justify-center bg-navegacion px-6 py-2.5 text-sm font-medium text-texto-inverso no-underline hover:bg-panel"
						>
							{roomWorkflow ? "Entrar a Adenda" : "Abrir demo"}
						</Link>
						<span className="font-etiqueta text-[11px] tracking-wider uppercase">
							Sin wallet para mirar
						</span>
					</div>
				</div>
			</section>
		</>
	)
}
