export const PASOS_HISTORIA = [
	{
		id: "conecta",
		numero: "1",
		codigo: "01 WALLET",
		titulo: "Conecta",
		detalle: "Vincula tu wallet en segundos.",
		narrativa:
			"Entras con tu correo y solo conectas Varial o Freighter cuando toca aprobar o firmar. Tus llaves privadas jamás salen de tu navegador.",
		tarjetaTitulo: "Varial / Wallet de Testnet",
		tarjetaSub:
			"Identidad verificada con SEP-53, sin contraseñas ni custodios.",
		colorTexto: "text-accion",
		colorBorde: "border-accion",
		colorFondo: "bg-accion",
		colorBadge: "bg-accion text-accion-texto",
		datos: [
			{ clave: "RED", valor: "Stellar Testnet" },
			{ clave: "CUSTODIA", valor: "100% en tu wallet" },
		],
	},
	{
		id: "fondea",
		numero: "2",
		codigo: "02 BÓVEDA",
		titulo: "Asegura",
		detalle: "Los fondos quedan asegurados antes de empezar.",
		narrativa:
			"El fondeo entra a la dirección muxed del contrato Bell y queda atado a los entregables del proyecto: tu seguro de cobro. Nadie trabaja sobre promesas vacías.",
		tarjetaTitulo: "W(pid, aid) · Bóveda Bell",
		tarjetaSub:
			"Push + Claim conciliado en cadena; reembolso automático si se cancela.",
		colorTexto: "text-aqua",
		colorBorde: "border-aqua",
		colorFondo: "bg-aqua",
		colorBadge: "bg-aqua text-accion-texto",
		datos: [
			{ clave: "RESPALDO", valor: "100% verificable" },
			{ clave: "ACTIVO", valor: "XLM · Testnet" },
		],
	},
	{
		id: "firma",
		numero: "3",
		codigo: "03 CONSENSO",
		titulo: "Firma",
		detalle: "Cada afectado aprueba el cambio en su nodo.",
		narrativa:
			"Si el alcance o presupuesto cambia, Adenda convoca únicamente al cliente y a los proveedores afectados. Los demás siguen trabajando sin trabas.",
		tarjetaTitulo: "Funder + Afectados",
		tarjetaSub:
			"O firman todos los involucrados o el contrato no mueve un centavo.",
		colorTexto: "text-rosa",
		colorBorde: "border-rosa",
		colorFondo: "bg-rosa",
		colorBadge: "bg-rosa text-accion-texto",
		datos: [
			{ clave: "REGLA", valor: "Todo o nada" },
			{ clave: "TRAZABILIDAD", valor: "Hash inmutable" },
		],
	},
	{
		id: "cobra",
		numero: "4",
		codigo: "04 PAGO",
		titulo: "Cobra rápido",
		detalle: "Al aprobar el entregable, la plata llega rápido.",
		narrativa:
			"El proveedor sube su evidencia, el cliente aprueba (o cuenta la ventana de 7 días) y la empresa libera varios pagos en una sola firma atómica con release_batch. Seguro de cobro incluido: la comisión solo se descuenta al liberar.",
		tarjetaTitulo: "release_batch · 1 TX",
		tarjetaSub:
			"Cada proveedor recibe su pago al liberarse su entregable, sin vueltas.",
		colorTexto: "text-uva",
		colorBorde: "border-uva",
		colorFondo: "bg-uva",
		colorBadge: "bg-uva text-accion-texto",
		datos: [
			{ clave: "EJECUCIÓN", valor: "1 transacción" },
			{ clave: "CIERRE", valor: "Informe PDF auditado" },
		],
	},
] as const

export type PasoHistoria = (typeof PASOS_HISTORIA)[number]
export type IdPaso = PasoHistoria["id"]

export const SEGMENTOS_REMATE = [
	{ texto: "CONECTA", clase: "text-accion" },
	{ texto: "→", clase: "text-texto-inverso-suave" },
	{ texto: "ASEGURA", clase: "text-aqua" },
	{ texto: "→", clase: "text-texto-inverso-suave" },
	{ texto: "FIRMA", clase: "text-rosa" },
	{ texto: "→", clase: "text-texto-inverso-suave" },
	{ texto: "COBRA", clase: "text-uva" },
] as const

export const TOTAL_LETRAS_REMATE = SEGMENTOS_REMATE.reduce(
	(acc, seg) => acc + seg.texto.length,
	0,
)
