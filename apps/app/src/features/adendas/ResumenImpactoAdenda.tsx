import { type AmendmentImpact } from "../../lib/adenda-client"
import { formatDeadline, formatUsdc } from "../../lib/adenda-format"

interface Props {
	impact: AmendmentImpact
	getNodeLabel: (nid: bigint) => string
}

export function ResumenImpactoAdenda({ impact, getNodeLabel }: Props) {
	return (
		<div className="grid gap-3 rounded-panel border border-exito-texto/25 bg-exito-fondo/60 p-4 text-texto">
			<h3 className="m-0 font-marca text-base font-bold text-exito-texto">
				Impacto simulado on-chain (preview_impact)
			</h3>

			<dl className="m-0 grid grid-cols-1 gap-3 text-sm tabular-nums sm:grid-cols-2 [&_dd]:m-0 [&_dd]:mt-0.5 [&_dd]:font-marca [&_dd]:font-bold [&_dt]:text-xs [&_dt]:text-texto-secundario">
				<div>
					<dt>Presupuesto</dt>
					<dd>
						{formatUsdc(impact.budget_before, { compact: true })} →{" "}
						{formatUsdc(impact.budget_after, { compact: true })}
					</dd>
				</div>
				<div>
					<dt>Delta neto</dt>
					<dd
						className={
							impact.delta >= 0n ? "text-exito-texto" : "text-riesgo-texto"
						}
					>
						{impact.delta >= 0n ? "+" : ""}
						{formatUsdc(impact.delta)}
					</dd>
				</div>
				<div>
					<dt>Fondeo adicional requerido</dt>
					<dd>{formatUsdc(impact.required_funding)}</dd>
				</div>
				<div>
					<dt>Fecha máxima del proyecto</dt>
					<dd>
						{formatDeadline(impact.max_deadline_before)} →{" "}
						{formatDeadline(impact.max_deadline_after)}
					</dd>
				</div>
			</dl>

			<div className="grid gap-1.5">
				<span className="text-xs font-semibold text-texto-secundario">
					Nodos afectados ({impact.affected.length})
				</span>
				<div className="flex flex-wrap gap-1.5">
					{impact.affected.map((nid) => (
						<span
							key={nid.toString()}
							className="rounded-control border border-borde bg-superficie px-2.5 py-1 text-xs font-semibold text-texto"
						>
							{getNodeLabel(nid)}
						</span>
					))}
				</div>
			</div>
		</div>
	)
}
