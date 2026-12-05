/** Dominio puro del flujo demo de depósito fiat (SEP-24, testnet). Sin React. */

export type EstadoDepositoDemo =
	| "started"
	| "pending_user"
	| "incomplete"
	| "complete"
	| "failed"

export interface DepositoDemo {
	id: string
	assetCode: string
	amount: string
	anchorDomain: string
	anchorTransactionId: string | null
	status: EstadoDepositoDemo
	interactiveUrl: string | null
	moreInfoUrl: string | null
}

export const ETIQUETA_ESTADO_DEPOSITO: Record<EstadoDepositoDemo, string> = {
	started: "Iniciado",
	pending_user: "Acción pendiente en tu wallet",
	incomplete: "Datos pendientes en el anchor",
	complete: "Completado",
	failed: "Fallido",
}

export interface PasoDepositoDemo {
	clave: string
	titulo: string
	descripcion: string
}

export const PASOS_DEPOSITO_DEMO: PasoDepositoDemo[] = [
	{
		clave: "inicio",
		titulo: "Depósito iniciado",
		descripcion: "Adenda abrió la transacción con el anchor de pruebas.",
	},
	{
		clave: "anchor",
		titulo: "Completa tus datos en el anchor",
		descripcion:
			"El KYC y el origen fiat se gestionan en la ventana del anchor, no en Adenda.",
	},
	{
		clave: "seguimiento",
		titulo: "Seguimiento del estado",
		descripcion:
			"Consultamos el estado SEP-24 en el anchor hasta que se completa o falla.",
	},
	{
		clave: "cierre",
		titulo: "Cierre",
		descripcion:
			"El anchor entrega el USDC de prueba; Adenda solo registra el resultado.",
	},
]

/** Índice del paso visible en la línea de tiempo para cada estado interno. */
export function pasoActualDeEstadoDeposito(estado: EstadoDepositoDemo): number {
	switch (estado) {
		case "started":
			return 0
		case "incomplete":
			return 1
		case "pending_user":
			return 2
		case "complete":
		case "failed":
			return 3
	}
}
