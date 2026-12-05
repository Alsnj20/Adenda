export const pasosConfiguracion = [
	{
		numero: 1,
		etiqueta: "Participantes",
		etiquetaCorta: "Participantes",
		resumenCorto: "Cliente, equipo y árbitro",
		titulo: "¿Quiénes participan?",
		descripcion:
			"Invita por correo al cliente que revisará el alcance y a los proveedores que harán los entregables. Usa el rol Árbitro para quien resolverá disputas.",
		acento: "bg-superficie-menta",
		insignia: "bg-accion text-accion-texto",
		bordeActivo: "border-accion",
	},
	{
		numero: 2,
		etiqueta: "Wallet",
		etiquetaCorta: "Wallet",
		resumenCorto: "Conectar y vincular Testnet",
		titulo: "Prepara tu wallet para firmar",
		descripcion:
			"Selecciona Stellar Testnet en Varial o Freighter, conecta tu cuenta y firma el mensaje de vinculación para asociarla a tu empresa.",
		acento: "bg-superficie-menta",
		insignia: "bg-accion text-accion-texto",
		bordeActivo: "border-accion",
	},
	{
		numero: 3,
		etiqueta: "Alcance y entregables",
		etiquetaCorta: "Alcance",
		resumenCorto: "Entregables, montos y fechas",
		titulo: "Define qué se entrega y cómo se paga",
		descripcion:
			"Describe el acuerdo y añade cada entregable con su responsable, monto y fecha. Indica las dependencias si una tarea espera a otra.",
		acento: "bg-superficie-menta",
		insignia: "bg-accion text-accion-texto",
		bordeActivo: "border-accion",
	},
	{
		numero: 4,
		etiqueta: "Revisión y activación",
		etiquetaCorta: "Revisión y activar",
		resumenCorto: "Aprobación y despliegue",
		titulo: "Del acuerdo a Stellar",
		descripcion:
			"Revisa la versión que recibió el cliente. Con su aprobación podrás activar el proyecto usando la wallet de empresa indicada en el alcance.",
		acento: "bg-superficie-menta",
		insignia: "bg-accion text-accion-texto",
		bordeActivo: "border-accion",
	},
] as const

type Paso = (typeof pasosConfiguracion)[number]

export type IndicacionPaso = {
	resumen: string
	detalle: string
	destino?: { numero: number; etiqueta: string }
}

export type EstadoAlcance = "Sin enviar" | "En revisión" | "Aprobado"

export function indicacionesConfiguracion({
	hayCliente,
	walletLista,
	estadoAlcance,
	walletDeActivacionLista,
}: {
	hayCliente: boolean
	walletLista: boolean
	estadoAlcance: EstadoAlcance
	walletDeActivacionLista: boolean
}): Record<Paso["numero"], IndicacionPaso> {
	return {
		1: hayCliente
			? {
					resumen: "El cliente ya tiene acceso",
					detalle:
						"Puedes invitar a más participantes o continuar con la configuración.",
				}
			: {
					resumen: "Empieza por el cliente",
					detalle:
						"Debe aceptar la invitación con ese correo para poder revisar y aprobar el alcance.",
				},
		2: walletLista
			? {
					resumen: "Wallet vinculada",
					detalle:
						"Esta dirección ya aparece entre las wallets de empresa que puedes elegir en el alcance.",
				}
			: {
					resumen: "La vinculación no mueve fondos",
					detalle:
						"La firma del mensaje demuestra que controlas la dirección. El proyecto se activa en el último paso.",
				},
		3: {
			resumen: "¿No aparece la wallet de alguien?",
			detalle:
				"Pídele que acepte la invitación, entre al proyecto y vincule su wallet. Su dirección aparecerá aquí.",
		},
		4:
			estadoAlcance === "Sin enviar"
				? {
						resumen: "Todavía no hay una versión para revisar",
						detalle: "Envía el alcance al cliente desde el paso anterior.",
						destino: { numero: 3, etiqueta: "Abrir alcance y entregables" },
					}
				: estadoAlcance === "En revisión"
					? {
							resumen: "Esperando la aprobación del cliente",
							detalle:
								"El cliente debe entrar al proyecto y aprobar la versión que aparece abajo.",
						}
					: walletDeActivacionLista
						? {
								resumen: "Listo para activar",
								detalle:
									"El alcance está aprobado. Revisa los datos y firma en Testnet para activar el proyecto.",
							}
						: {
								resumen: "Conecta la wallet indicada en el alcance",
								detalle:
									"La aprobación ya está registrada. Para activar en Testnet, conecta y vincula la dirección de empresa que figura en esta versión.",
								destino: { numero: 2, etiqueta: "Abrir wallet" },
							},
	}
}

export function GuiaConfiguracionProyecto({ paso }: { paso: Paso }) {
	return (
		<header className={`grid gap-3 px-6 py-6 sm:px-8 sm:py-7 ${paso.acento}`}>
			<span className="w-fit bg-navegacion px-2.5 py-1 font-etiqueta text-[11px] tracking-[0.12em] text-accion uppercase">
				Paso {paso.numero} de {pasosConfiguracion.length} · {paso.etiqueta}
			</span>
			<h2
				id={`configuracion-paso-${paso.numero}`}
				className="m-0 font-marca text-[clamp(1.5rem,3vw,2.1rem)] leading-tight font-normal text-texto"
			>
				{paso.titulo}
			</h2>
			<p className="m-0 max-w-2xl text-sm leading-relaxed text-texto/80">
				{paso.descripcion}
			</p>
		</header>
	)
}
