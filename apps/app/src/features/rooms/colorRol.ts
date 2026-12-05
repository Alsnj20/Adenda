import type { Role } from "./room-api"

const CLASES_ROL: Record<Role, string> = {
	business:
		"bg-accion text-accion-texto font-etiqueta uppercase tracking-wider",
	client: "bg-rosa text-accion-texto font-etiqueta uppercase tracking-wider",
	provider: "bg-aqua text-accion-texto font-etiqueta uppercase tracking-wider",
	arbiter: "bg-uva text-accion-texto font-etiqueta uppercase tracking-wider",
	operator: "bg-sol text-accion-texto font-etiqueta uppercase tracking-wider",
}

export function claseBadgeRol(role: Role): string {
	return (
		CLASES_ROL[role] ??
		"bg-navegacion text-texto-inverso font-etiqueta uppercase tracking-wider"
	)
}
