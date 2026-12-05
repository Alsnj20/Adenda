import { type FormEvent, useEffect } from "react"
import type { NodeView } from "../../lib/adenda-client"
import { formatDeadline, formatUsdc, shortAddr } from "../../lib/adenda-format"
import type { DisputeLog } from "../../lib/rooms-client"
import { botonPrimario, botonSecundario, campo } from "../../styles/controles"

interface Props {
	node: NodeView
	disputes: DisputeLog[]
	drawerTitle: string
	drawerDesc: string
	drawerEvidences: string
	onTitleChange: (v: string) => void
	onDescChange: (v: string) => void
	onEvidencesChange: (v: string) => void
	onSave: (e: FormEvent) => void
	onClose: () => void
}

export function DetalleEntregable({
	node,
	disputes,
	drawerTitle,
	drawerDesc,
	drawerEvidences,
	onTitleChange,
	onDescChange,
	onEvidencesChange,
	onSave,
	onClose,
}: Props) {
	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose()
		}
		window.addEventListener("keydown", onKeyDown)
		return () => window.removeEventListener("keydown", onKeyDown)
	}, [onClose])

	const nodeDisputes = disputes.filter((d) => d.nid === Number(node.id))

	return (
		<div
			className="fixed inset-0 z-50 flex justify-end bg-navegacion/55"
			onClick={onClose}
			role="presentation"
		>
			<aside
				className="flex h-dvh w-full max-w-md flex-col gap-4 overflow-y-auto bg-superficie p-5 text-texto shadow-xl"
				onClick={(e) => e.stopPropagation()}
				role="dialog"
				aria-modal="true"
				aria-labelledby="detalle-entregable-titulo"
			>
				<div className="flex items-start justify-between gap-3 border-b border-borde pb-3">
					<div>
						<p className="m-0 font-etiqueta text-[0.6875rem] tracking-wide text-texto-secundario uppercase">
							Detalle del entregable
						</p>
						<h2
							id="detalle-entregable-titulo"
							className="mt-0.5 mb-0 font-marca text-xl font-bold text-texto"
						>
							Entregable #{node.id.toString()}
						</h2>
						<p className="mt-1 mb-0 font-etiqueta text-xs text-texto-secundario">
							Proveedor: {shortAddr(node.payee)}
						</p>
					</div>
					<button
						type="button"
						className={`${botonSecundario} cursor-pointer`}
						onClick={onClose}
					>
						Cerrar ✕
					</button>
				</div>

				<dl className="m-0 grid grid-cols-2 gap-3 rounded-panel border border-borde bg-fondo p-4 text-sm tabular-nums [&_dd]:m-0 [&_dd]:mt-0.5 [&_dd]:font-semibold [&_dt]:text-xs [&_dt]:text-texto-secundario">
					<div>
						<dt>Estado on-chain</dt>
						<dd>
							{node.status}
							{node.blocked ? " (Bloqueado)" : ""}
						</dd>
					</div>
					<div>
						<dt>Fondeo</dt>
						<dd>
							{formatUsdc(node.funded_amount, { compact: true })} /{" "}
							{formatUsdc(node.amount, { compact: true })}
						</dd>
					</div>
					<div>
						<dt>Fecha límite</dt>
						<dd>{formatDeadline(node.deadline)}</dd>
					</div>
					<div>
						<dt>Dependencias</dt>
						<dd>
							{node.dependencies && node.dependencies.length > 0
								? node.dependencies.map((d) => `#${d.toString()}`).join(", ")
								: "Ninguna (raíz)"}
						</dd>
					</div>
					{node.delivered_at != null && node.delivered_at > 0n && (
						<div>
							<dt>Entregado el</dt>
							<dd>{formatDeadline(node.delivered_at)}</dd>
						</div>
					)}
					{node.review_deadline != null && node.review_deadline > 0n && (
						<div>
							<dt>Fin revisión 7d</dt>
							<dd>{formatDeadline(node.review_deadline)}</dd>
						</div>
					)}
				</dl>

				<div className="grid gap-2">
					<h3 className="m-0 font-marca text-sm font-bold text-texto">
						Historial de entregas y disputas ({nodeDisputes.length})
					</h3>
					{nodeDisputes.length === 0 ? (
						<p className="m-0 text-xs text-texto-secundario">
							Sin registros de entregas ni disputas todavía.
						</p>
					) : (
						<div className="grid max-h-44 gap-2 overflow-y-auto">
							{nodeDisputes.map((entry) => (
								<div
									key={entry.id}
									className="rounded-control border border-borde bg-fondo p-2.5 text-xs"
								>
									<div className="flex flex-wrap justify-between gap-2 font-semibold text-texto">
										<span>
											{entry.action === "deliver"
												? "Entrega"
												: entry.action === "dispute"
													? "Disputa"
													: "Resolución"}{" "}
											· {entry.actor}
										</span>
										<span className="font-normal text-texto-secundario">
											{new Date(entry.createdAt).toLocaleString("es-CL", {
												dateStyle: "short",
												timeStyle: "short",
											})}
										</span>
									</div>
									<p className="mt-1 mb-0 text-texto-secundario">
										{entry.note}
									</p>
									{entry.evidenceUri && (
										<p className="mt-1 mb-0 font-etiqueta text-[0.7rem] text-texto-secundario wrap-anywhere">
											{entry.evidenceUri}
										</p>
									)}
								</div>
							))}
						</div>
					)}
				</div>

				<form
					onSubmit={onSave}
					className="grid gap-3 border-t border-borde pt-3"
				>
					<div className="flex flex-col gap-1">
						<label
							className="text-sm font-semibold text-texto"
							htmlFor="drawer-title"
						>
							Título (local)
						</label>
						<input
							id="drawer-title"
							type="text"
							className={`${campo} w-full`}
							value={drawerTitle}
							onChange={(e) => onTitleChange(e.target.value)}
							placeholder={`Entregable #${node.id.toString()}`}
						/>
					</div>

					<div className="flex flex-col gap-1">
						<label
							className="text-sm font-semibold text-texto"
							htmlFor="drawer-desc"
						>
							Descripción / alcance (local)
						</label>
						<textarea
							id="drawer-desc"
							rows={3}
							className={`${campo} min-h-[88px] w-full resize-y`}
							value={drawerDesc}
							onChange={(e) => onDescChange(e.target.value)}
							placeholder="Notas del entregable..."
						/>
					</div>

					<div className="flex flex-col gap-1">
						<label
							className="text-sm font-semibold text-texto"
							htmlFor="drawer-evidence"
						>
							Evidencias / URLs (una por línea)
						</label>
						<textarea
							id="drawer-evidence"
							rows={3}
							className={`${campo} min-h-[88px] w-full resize-y font-etiqueta text-xs`}
							value={drawerEvidences}
							onChange={(e) => onEvidencesChange(e.target.value)}
							placeholder={"https://github.com/...\nhttps://figma.com/..."}
						/>
					</div>

					<div className="flex flex-wrap justify-end gap-2 pt-2">
						<button
							type="button"
							className={`${botonSecundario} cursor-pointer`}
							onClick={onClose}
						>
							Cancelar
						</button>
						<button type="submit" className={`${botonPrimario} cursor-pointer`}>
							Guardar metadatos
						</button>
					</div>
				</form>
			</aside>
		</div>
	)
}
