import React from "react"
import type { ProjectRole } from "../hooks/useRole"
import styles from "./adenda.module.css"

export interface RoleBadgeProps {
	role: ProjectRole
}

export const RoleBadge: React.FC<RoleBadgeProps> = ({ role }) => {
	const badges: Array<{ label: string; cls: string | undefined }> = []

	if (role.isPlatformAdmin) {
		badges.push({
			label: role.isAdmin ? "Operador Bell · Admin / PM" : "Operador Bell (Platform Admin)",
			cls: styles.badgeIndigo,
		})
	} else if (role.isAdmin && role.isFunder) {
		badges.push({ label: "Admin / Funder", cls: styles.badgeIndigo })
	} else if (role.isAdmin) {
		badges.push({ label: "Admin / PM", cls: styles.badgeIndigo })
	}

	if (role.isFunder && !(role.isAdmin && !role.isPlatformAdmin)) {
		badges.push({ label: "Funder / Cliente", cls: styles.badgeTeal })
	}

	if (role.isArbiter) {
		badges.push({ label: "Árbitro Neutral", cls: styles.badgeGreen })
	}

	if (role.payeeNodeIds.length > 0) {
		const ids = role.payeeNodeIds.map((id) => `#${id.toString()}`).join(", ")
		badges.push({ label: `Proveedor (${ids})`, cls: styles.badgeYellow })
	}

	if (badges.length === 0) {
		badges.push({ label: "Observador", cls: styles.badgeGray })
	}

	return (
		<span
			style={{ display: "inline-flex", gap: "0.4rem", flexWrap: "wrap" }}
			data-testid="role-badge"
		>
			{badges.map((b) => (
				<span key={b.label} className={`${styles.badge} ${b.cls}`}>
					{b.label}
				</span>
			))}
		</span>
	)
}

export default RoleBadge
