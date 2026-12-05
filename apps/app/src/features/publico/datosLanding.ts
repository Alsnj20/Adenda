export const CAPACIDADES = [
	{
		codigo: "01",
		punto: "bg-uva",
		activoClase: "border-t-uva bg-uva-suave/70",
		badge: "bg-uva text-accion-texto",
		etiqueta: "N nodos · 1 acuerdo",
		titulo: "Adendas multiparte",
		detalle: "Cambia monto, plazo o alcance sin rehacer el contrato.",
	},
	{
		codigo: "02",
		punto: "bg-verde-ir",
		activoClase: "border-t-accion bg-superficie-menta",
		badge: "bg-accion text-accion-texto",
		etiqueta: "Semáforo en vivo",
		titulo: "Tablero del proyecto",
		detalle: "Consulta el estado de los entregables y sus fondos.",
	},
	{
		codigo: "03",
		punto: "bg-aqua",
		activoClase: "border-t-aqua bg-aqua-suave/70",
		badge: "bg-aqua text-accion-texto",
		etiqueta: "release_batch · 1 TX",
		titulo: "Pagos en lote",
		detalle: "Libera varios nodos con una sola firma.",
	},
	{
		codigo: "04",
		punto: "bg-rosa",
		activoClase: "border-t-rosa bg-rosa-suave/65",
		badge: "bg-rosa text-accion-texto",
		etiqueta: "Cancelación segura",
		titulo: "Reembolso auto",
		detalle: "Si se cancela, el fondeo vuelve solo.",
	},
	{
		codigo: "05",
		punto: "bg-sol",
		activoClase: "border-t-sol bg-sol-suave/70",
		badge: "bg-sol text-accion-texto",
		etiqueta: "W(pid, aid) · Stellar",
		titulo: "Conciliación Bell",
		detalle: "Cada peso cuadra con su evento en Stellar.",
	},
	{
		codigo: "06",
		punto: "bg-verde-ir",
		activoClase: "border-t-verde-ir bg-exito-fondo/75",
		badge: "bg-navegacion text-accion",
		etiqueta: "Hash inmutable",
		titulo: "Audit trail",
		detalle: "Historial firmable de cada decisión.",
	},
] as const

export const ROLES = [
	{
		numero: "01",
		titulo: "Cliente",
		colorEtiqueta: "bg-rosa text-accion-texto",
		columnas: [
			{ clave: "FONDEA", valor: "Pone el fondeo" },
			{ clave: "FIRMA", valor: "Aprueba el alcance" },
			{ clave: "RECIBE", valor: "Reembolso si corresponde" },
		],
	},
	{
		numero: "02",
		titulo: "Empresa",
		colorEtiqueta: "bg-accion text-accion-texto",
		columnas: [
			{ clave: "PROPONE", valor: "Crea la adenda" },
			{ clave: "SIGUE", valor: "Avance de entregables" },
			{ clave: "CONVOCA", valor: "Junta firmas" },
		],
	},
	{
		numero: "03",
		titulo: "Proveedor",
		colorEtiqueta: "bg-aqua text-accion-texto",
		columnas: [
			{ clave: "FIRMA", valor: "Firma cambios que le afectan" },
			{ clave: "ENTREGA", valor: "Sube evidencia" },
			{ clave: "COBRA", valor: "Al aprobar cobra" },
		],
	},
] as const

export const PREGUNTAS = [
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
			"Cada firmante paga su firma; el seguro de cobro se descuenta solo al liberar el pago.",
	},
	{
		pregunta: "¿Cómo se resuelven disputas?",
		respuesta:
			"Con evidencia en el audit trail y resolución del Árbitro neutral dentro de la ventana de 7 días.",
	},
	{
		pregunta: "¿Necesito wallet para mirar?",
		respuesta:
			"Puedes entrar con tu correo y consultar los proyectos a los que tienes acceso. Vincula tu wallet cuando necesites firmar en Stellar.",
	},
	{
		pregunta: "¿Qué pasa si se cancela el proyecto?",
		respuesta:
			"Se cierra mediante cancel_project (2-de-2 o Árbitro) devolviendo el saldo no liberado.",
	},
] as const
