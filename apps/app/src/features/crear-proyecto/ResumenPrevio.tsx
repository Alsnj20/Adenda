import type { PayoutMode } from "../../lib/adenda-client"
import { formatUsdc, shortAddr } from "../../lib/adenda-format"
import { panel } from "../../styles/controles"
import { type NodeDraft, resumirBorradores } from "./modelo"

interface Props {
	address: string | null | undefined
	projectName: string
	clientName: string
	funder: string
	payoutMode: PayoutMode
	nodeDrafts: NodeDraft[]
	createdProjectId: bigint | null
}

export function ResumenPrevio({
	address,
	projectName,
	clientName,
	funder,
	payoutMode,
	nodeDrafts,
	createdProjectId,
}: Props) {
	const resumen = resumirBorradores(nodeDrafts)
	const nombreVisible = projectName.trim() || "Proyecto sin nombre"
	const clienteVisible =
		clientName.trim() ||
		(funder.trim() ? shortAddr(funder.trim()) : "Cliente pendiente")
	const modoTexto =
		payoutMode === "ByDeliverable" ? "Por entregables" : "Todo o nada"

	const desglose = resumen.partes
		.map((parte) =>
			parte.stroops != null
				? `${parte.etiqueta} ${formatUsdc(parte.stroops, { compact: true })}`
				: parte.etiqueta,
		)
		.join(" · ")

	const hayAlerta = resumen.errorDependencias || resumen.tieneCiclos
	const etiquetaFlujo = resumen.errorDependencias
		? "Revisa el formato de dependencias (IDs numéricos)"
		: resumen.tieneCiclos
			? "Se detectó una dependencia circular en el borrador"
			: "Sin círculos: flujo directo a entregables"

	return (
		<aside
			className={`${panel} grid min-w-0 gap-3 md:p-6 xl:sticky xl:top-6`}
			aria-label="Resumen previo del proyecto"
		>
			<p className="m-0 font-etiqueta text-[0.6875rem] tracking-wide text-texto-secundario uppercase">
				{createdProjectId != null
					? `Resumen · Proyecto #${createdProjectId.toString()}`
					: "Resumen previo"}
			</p>
			<p className="m-0 font-marca text-base leading-snug font-bold text-texto wrap-anywhere">
				{nombreVisible} · {clienteVisible}
			</p>
			{desglose && (
				<p className="m-0 text-sm leading-relaxed text-texto-secundario tabular-nums">
					{desglose}
				</p>
			)}
			<span
				className={`inline-flex w-fit items-center rounded-control px-3 py-1 text-xs font-semibold ${
					hayAlerta
						? "bg-revision-fondo text-revision-texto"
						: "bg-exito-fondo text-exito-texto"
				}`}
			>
				{etiquetaFlujo}
			</span>
			<dl className="m-0 grid grid-cols-2 gap-3 border-t border-borde pt-3 tabular-nums [&_dd]:m-0 [&_dd]:mt-0.5 [&_dd]:font-marca [&_dd]:text-lg [&_dd]:font-bold [&_dd]:text-texto [&_dt]:text-xs [&_dt]:text-texto-secundario">
				<div>
					<dt>Presupuesto estimado</dt>
					<dd>
						{resumen.totalStroops > 0n
							? formatUsdc(resumen.totalStroops, { compact: true })
							: "—"}
					</dd>
				</div>
				<div>
					<dt>Entregables</dt>
					<dd>
						{resumen.registrados > 0
							? `${resumen.registrados}/${resumen.cantidad}`
							: resumen.cantidad}
					</dd>
				</div>
				<div>
					<dt>Modo de pago</dt>
					<dd>{modoTexto}</dd>
				</div>
				<div>
					<dt>Admin / PM</dt>
					<dd>{address ? shortAddr(address) : "Sin conectar"}</dd>
				</div>
			</dl>
		</aside>
	)
}
