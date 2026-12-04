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
		titulo: "Tablero 5s",
		detalle: "Mira el estado real del proyecto en cinco segundos.",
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
		etiqueta: "CLIENTE",
		titulo: "Cliente",
		colorEtiqueta: "bg-rosa text-accion-texto",
		bordeActivo: "border-t-rosa",
		fondoActivo: "bg-rosa-suave/55",
		numeroActivo: "text-rosa",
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
		bordeActivo: "border-t-accion",
		fondoActivo: "bg-exito-fondo/70",
		numeroActivo: "text-verde-ir",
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
		bordeActivo: "border-t-aqua",
		fondoActivo: "bg-aqua-suave/60",
		numeroActivo: "text-aqua",
		columnas: [
			{ clave: "FIRMA", valor: "Acepta alcance" },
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
