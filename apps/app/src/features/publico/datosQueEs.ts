export const BLOQUES_QUE_ES = [
	{
		numero: "01",
		etiqueta: "EL PROBLEMA",
		titulo: "El cambio se pierde en el chat",
		resumen:
			"Cuando un proyecto cambia a mitad de camino, lo pactado queda regado entre mensajes, correos y hojas sueltas.",
		bordeActivo: "border-s-rosa",
		badgeActivo: "bg-rosa text-accion-texto",
		barraActiva: "bg-rosa",
		tipo: "lista" as const,
		colorPunto: "bg-rojo-alto",
		puntos: [
			"Acuerdos por chat que nadie encuentra",
			"Montos en Excel desconectado",
			"Peleas por qué se pagó y cuándo",
		],
	},
	{
		numero: "02",
		etiqueta: "LA IDEA",
		titulo: "Un acuerdo con N nodos",
		resumen:
			"Cada cambio se convierte en una adenda estructurada con presupuesto protegido y responsables claros antes de ejecutar.",
		bordeActivo: "border-s-accion",
		badgeActivo: "bg-accion text-accion-texto",
		barraActiva: "bg-accion",
		tipo: "lista" as const,
		colorPunto: "bg-verde-ir",
		puntos: [
			"N nodos con monto y responsable",
			"Firman únicamente afectados + funder",
			"Todo o nada: sin firmas no hay pago",
		],
	},
	{
		numero: "03",
		etiqueta: "EL RESULTADO",
		titulo: "Se lee en 5 segundos",
		resumen:
			"Sin interpretar contratos ni revisar chats: un semáforo único le dice a cada persona exactamente qué puede hacer.",
		bordeActivo: "border-s-aqua",
		badgeActivo: "bg-aqua text-accion-texto",
		barraActiva: "bg-aqua",
		tipo: "semaforo" as const,
		estados: [
			{
				estado: "VERDE",
				accion: "cobra",
				detalle: "Fondos asegurados y aprobados",
				clase: "bg-verde-ir text-texto-inverso",
			},
			{
				estado: "AMARILLO",
				accion: "espera",
				detalle: "Falta firma o revisión activa",
				clase: "bg-amarillo-espera text-accion-texto",
			},
			{
				estado: "ROJO",
				accion: "no trabajes",
				detalle: "Sin respaldo en bóveda todavía",
				clase: "bg-rojo-alto text-texto-inverso",
			},
		],
	},
] as const

export const PUNTOS_SCROLL = [0.12, 0.5, 0.88] as const
