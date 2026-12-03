import { type FC } from "react"
import { type ProjectDashboard } from "../lib/adenda-client"
import { formatBps, formatUsdc } from "../lib/adenda-format"
import { panel } from "../styles/controles"

export interface KpiBarProps {
	dashboard: ProjectDashboard
	vaultBalance: bigint
	unallocatedVault: bigint
}

export const KpiBar: FC<KpiBarProps> = ({
	dashboard,
	vaultBalance,
	unallocatedVault,
}) => {
	const cobertura = Math.max(0, Math.min(10_000, dashboard.coverage_bps))
	const faltante =
		dashboard.budget > dashboard.funded
			? dashboard.budget - dashboard.funded
			: 0n

	return (
		<dl
			className="m-0 grid grid-cols-2 gap-3 tabular-nums md:grid-cols-3 md:gap-4 [&_dd]:m-0 [&_dd]:mt-1 [&_dd]:font-marca [&_dd]:text-xl [&_dd]:font-bold [&_dd]:text-texto [&_dd]:wrap-anywhere [&_dt]:text-xs [&_dt]:font-medium [&_dt]:text-texto-secundario md:[&_dt]:text-sm"
			aria-label="Indicadores del proyecto"
		>
			<div className={panel}>
				<dt>Presupuesto total</dt>
				<dd>
					{formatUsdc(dashboard.budget, { compact: true })}
					<small className="mt-1 block font-app text-xs font-normal text-texto-secundario">
						{dashboard.nodes.length} entregable
						{dashboard.nodes.length === 1 ? "" : "s"}
					</small>
				</dd>
			</div>

			<div className={panel}>
				<dt>Fondeado</dt>
				<dd>
					{formatUsdc(dashboard.funded, { compact: true })}
					<small className="mt-1 block font-app text-xs font-normal text-texto-secundario">
						Faltante: {formatUsdc(faltante, { compact: true })}
					</small>
				</dd>
			</div>

			<div className={panel}>
				<dt>Cobertura</dt>
				<dd>
					{formatBps(dashboard.coverage_bps)}
					<progress
						className="mt-2 block h-1.5 w-full overflow-hidden rounded-none border-0 bg-progreso-fondo text-progreso [&::-moz-progress-bar]:bg-progreso [&::-webkit-progress-bar]:bg-progreso-fondo [&::-webkit-progress-value]:bg-progreso"
						value={cobertura}
						max={10_000}
						aria-label="Cobertura del presupuesto"
					/>
				</dd>
			</div>

			<div className={panel}>
				<dt>Sin respaldo completo</dt>
				<dd>
					<span className="inline-flex flex-wrap items-center gap-2">
						<span>{dashboard.at_risk}</span>
						<span
							className={`rounded-control px-2 py-0.5 font-app text-xs font-semibold ${
								dashboard.at_risk > 0
									? "bg-riesgo-fondo text-riesgo-texto"
									: "bg-exito-fondo text-exito-texto"
							}`}
						>
							{dashboard.at_risk > 0 ? "Atención" : "Al día"}
						</span>
					</span>
					<small className="mt-1 block font-app text-xs font-normal text-texto-secundario">
						Sin fondeo o bloqueados
					</small>
				</dd>
			</div>

			<div className={panel}>
				<dt>Versión</dt>
				<dd>
					<span className="inline-flex flex-wrap items-center gap-2">
						<span>v{dashboard.version.toString()}</span>
						<span className="rounded-control bg-fondo px-2 py-0.5 font-etiqueta text-[0.6875rem] font-semibold text-texto-secundario">
							On-chain
						</span>
					</span>
					<small className="mt-1 block font-app text-xs font-normal text-texto-secundario">
						Contrato versionado
					</small>
				</dd>
			</div>

			<div className={panel}>
				<dt>Bóveda Bell</dt>
				<dd>
					{formatUsdc(vaultBalance, { compact: true })}
					<small
						className={`mt-1 block font-app text-xs ${
							unallocatedVault > 0n
								? "font-semibold text-foco"
								: "font-normal text-texto-secundario"
						}`}
					>
						Disponible: {formatUsdc(unallocatedVault, { compact: true })}
					</small>
				</dd>
			</div>
		</dl>
	)
}

export default KpiBar
