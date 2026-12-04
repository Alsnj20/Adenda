import type { FC } from "react"
import type { ProjectRole } from "../hooks/useRole"

export interface RoleBadgeProps {
	role: ProjectRole
}

const pillBase =
	"inline-flex items-center rounded-control px-2.5 py-1 text-xs font-semibold"

export const RoleBadge: FC<RoleBadgeProps> = ({ role }) => {
	const badges: Array<{ label: string; cls: string }> = []

	if (role.isPlatformAdmin) {
		badges.push({
			label: role.isAdmin
				? "Operador Bell · Admin / PM"
				: "Operador Bell (Platform Admin)",
			cls: "bg-navegacion text-texto-inverso",
		})
	} else if (role.isAdmin && role.isFunder) {
		badges.push({
			label: "Admin / Funder",
			cls: "bg-navegacion text-texto-inverso",
		})
	} else if (role.isAdmin) {
		badges.push({
			label: "Admin / PM",
			cls: "bg-navegacion text-texto-inverso",
		})
	}

	if (role.isFunder && !(role.isAdmin && !role.isPlatformAdmin)) {
		badges.push({
			label: "Funder / Cliente",
			cls: "bg-exito-fondo text-exito-texto",
		})
	}

	if (role.isArbiter) {
		badges.push({
			label: "Árbitro Neutral",
			cls: "bg-exito-fondo text-exito-texto",
		})
	}

	if (role.payeeNodeIds.length > 0) {
		const ids = role.payeeNodeIds.map((id) => `#${id.toString()}`).join(", ")
		badges.push({
			label: `Proveedor (${ids})`,
			cls: "bg-revision-fondo text-revision-texto",
		})
	}

	if (badges.length === 0) {
		badges.push({
			label: "Observador",
			cls: "bg-fondo text-texto-secundario border border-borde",
		})
	}

	return (
		<span
			className="inline-flex flex-wrap items-center gap-1.5"
			data-testid="role-badge"
		>
			{badges.map((b) => (
				<span key={b.label} className={`${pillBase} ${b.cls}`}>
					{b.label}
				</span>
			))}
		</span>
	)
}

export default RoleBadge
