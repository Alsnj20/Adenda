export const panel = "rounded-panel border-0 bg-superficie p-5 sm:p-6"

const boton =
	"inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-control border-0 px-4 py-2 text-center text-sm font-normal no-underline transition-colors"

export const botonPrimario = `${boton} bg-accion text-accion-texto hover:bg-accion/85`
export const botonSecundario = `${boton} bg-superficie text-texto hover:bg-fondo`
export const botonPeligro = `${boton} bg-riesgo-fondo text-riesgo-texto hover:bg-riesgo-fondo/80`
export const campo =
	"min-h-10 min-w-0 rounded-control border border-borde/80 bg-superficie px-3 py-2 text-sm text-texto placeholder:text-texto-secundario"
export const enlaceAccion =
	"inline-flex min-h-9 items-center gap-1 text-sm font-normal underline-offset-4 hover:underline"
