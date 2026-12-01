import React from "react"
import type { ProjectDashboard } from "../lib/adenda-client"
import { formatBps, formatUsdc } from "../lib/adenda-format"
import styles from "./adenda.module.css"

export interface KpiBarProps {
	dashboard: ProjectDashboard
	vaultBalance: bigint
	unallocatedVault: bigint
}

export const KpiBar: React.FC<KpiBarProps> = ({
	dashboard,
	vaultBalance,
	unallocatedVault,
}) => {
	const coveragePct = Math.max(
		0,
		Math.min(100, Math.round(dashboard.coverage_bps / 100)),
	)

	return (
		<section className={styles.kpiGrid} aria-label="Indicadores del proyecto">
			<div className={styles.kpiCard}>
				<span className={styles.kpiLabel}>Presupuesto total</span>
				<span className={styles.kpiValue}>
					{formatUsdc(dashboard.budget, { compact: true })}
				</span>
				<span className={styles.kpiSub}>
					{dashboard.nodes.length} entregable
					{dashboard.nodes.length === 1 ? "" : "s"}
				</span>
			</div>

			<div className={styles.kpiCard}>
				<span className={styles.kpiLabel}>Fondeado</span>
				<span className={styles.kpiValue}>
					{formatUsdc(dashboard.funded, { compact: true })}
				</span>
				<span className={styles.kpiSub}>
					Faltante:{" "}
					{formatUsdc(
						dashboard.budget > dashboard.funded
							? dashboard.budget - dashboard.funded
							: 0n,
						{ compact: true },
					)}
				</span>
			</div>

			<div className={styles.kpiCard}>
				<span className={styles.kpiLabel}>Cobertura</span>
				<span className={styles.kpiValue}>
					{formatBps(dashboard.coverage_bps)}
				</span>
				<div className={styles.progressTrack} aria-hidden="true">
					<div
						className={styles.progressFill}
						style={{
							width: `${coveragePct}%`,
							background:
								coveragePct >= 100
									? "var(--adenda-green)"
									: coveragePct > 0
										? "var(--adenda-yellow)"
										: "var(--adenda-gray)",
						}}
					/>
				</div>
			</div>

			<div className={styles.kpiCard}>
				<span className={styles.kpiLabel}>Sin respaldo completo</span>
				<div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
					<span className={styles.kpiValue}>{dashboard.at_risk}</span>
					<span
						className={`${styles.badge} ${
							dashboard.at_risk > 0 ? styles.badgeRed : styles.badgeGreen
						}`}
					>
						{dashboard.at_risk > 0 ? "Atención" : "Al día"}
					</span>
				</div>
				<span className={styles.kpiSub}>Entregables sin fondeo o bloqueados</span>
			</div>

			<div className={styles.kpiCard}>
				<span className={styles.kpiLabel}>Versión</span>
				<div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
					<span className={styles.kpiValue}>v{dashboard.version.toString()}</span>
					<span className={`${styles.badge} ${styles.badgeIndigo}`}>On-chain</span>
				</div>
				<span className={styles.kpiSub}>Contrato versionado</span>
			</div>

			<div className={styles.kpiCard}>
				<span className={styles.kpiLabel}>Bóveda Bell</span>
				<span className={styles.kpiValue}>
					{formatUsdc(vaultBalance, { compact: true })}
				</span>
				<span
					className={styles.kpiSub}
					style={
						unallocatedVault > 0n
							? { color: "var(--adenda-indigo)", fontWeight: 600 }
							: undefined
					}
				>
					Disponible: {formatUsdc(unallocatedVault, { compact: true })}
				</span>
			</div>
		</section>
	)
}

export default KpiBar
