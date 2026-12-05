/** Dominio puro del flujo demo de retiro fiat (SEP-24, testnet). Sin React. */

export type EstadoRetiroDemo =
	| "started"
	| "pending_user"
	| "incomplete"
	| "complete"
	| "failed"

export interface RetiroDemo {
	id: string
	assetCode: string
	amount: string
	anchorDomain: string
	anchorTransactionId: string | null
	status: EstadoRetiroDemo
	interactiveUrl: string | null
	moreInfoUrl: string | null
}

export const ETIQUETA_ESTADO_RETIRO: Record<EstadoRetiroDemo, string> = {
	started: "Iniciado",
	pending_user: "Acción pendiente en tu wallet",
	incomplete: "Datos pendientes en el anchor",
	complete: "Completado",
	failed: "Fallido",
}

export interface PasoRetiroDemo {
	clave: string
	titulo: string
	descripcion: string
}

export const PASOS_RETIRO_DEMO: PasoRetiroDemo[] = [
	{
		clave: "inicio",
		titulo: "Retiro iniciado",
		descripcion: "Adenda abrió la transacción con el anchor de pruebas.",
	},
	{
		clave: "anchor",
		titulo: "Completa tus datos en el anchor",
		descripcion:
			"El KYC y la cuenta de destino se gestionan en la ventana del anchor, no en Adenda.",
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
		descripcion: "El anchor envía el fiat; Adenda solo registra el resultado.",
	},
]

/** Índice del paso visible en la línea de tiempo para cada estado interno. */
export function pasoActualDeEstado(estado: EstadoRetiroDemo): number {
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
