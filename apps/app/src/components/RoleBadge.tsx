import React from "react"
import type { ProjectRole } from "../hooks/useRole"
import styles from "./adenda.module.css"

export interface RoleBadgeProps {
	role: ProjectRole
}

export const RoleBadge: React.FC<RoleBadgeProps> = ({ role }) => {
	let label = "Observador"
	let toneClass = styles.badgeGray

	if (role.isAdmin && role.isFunder) {
		label = "Admin / Funder"
		toneClass = styles.badgeIndigo
	} else if (role.isAdmin) {
		label = "Admin / PM"
		toneClass = styles.badgeIndigo
	} else if (role.isFunder) {
		label = "Funder / Cliente"
		toneClass = styles.badgeTeal
	} else if (role.payeeNodeIds.length > 0) {
		const ids = role.payeeNodeIds.map((id) => `#${id.toString()}`).join(", ")
		label = `Proveedor (${ids})`
		toneClass = styles.badgeYellow
	}

	return (
		<span className={`${styles.badge} ${toneClass}`} data-testid="role-badge">
			{label}
		</span>
	)
}

export default RoleBadge
