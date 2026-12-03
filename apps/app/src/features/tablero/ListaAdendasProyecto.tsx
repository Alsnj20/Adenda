import { Link } from "react-router-dom"
import { type Amendment } from "../../lib/adenda-client"
import { formatUsdc } from "../../lib/adenda-format"
import { type AmendmentMeta } from "../../lib/adenda-meta"
import { botonSecundario, enlaceAccion, panel } from "../../styles/controles"

interface Props {
	pid: bigint
	amendments: Amendment[]
	canPropose: boolean
	getAmendmentMeta: (aid: bigint) => AmendmentMeta | null
	onOpenWizard: () => void
}

export function ListaAdendasProyecto({
	pid,
	amendments,
	canPropose,
	getAmendmentMeta,
	onOpenWizard,
}: Props) {
	return (
		<section className={`${panel} grid min-w-0 gap-4 md:p-6`}>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 className="m-0 font-marca text-lg font-bold text-texto">
						Adendas pendientes e historial
					</h2>
					<p className="mt-1 mb-0 text-sm text-texto-secundario">
						Cada adenda agrupa cambios atómicos, firmas requeridas y su propia
						dirección Bell{" "}
						<code className="rounded-control border border-borde bg-fondo px-1.5 py-0.5 font-etiqueta text-xs text-texto">
							W(pid, aid)
						</code>
						.
					</p>
				</div>
				{canPropose && (
					<button
						type="button"
						className={`${botonSecundario} cursor-pointer`}
						onClick={onOpenWizard}
					>
						+ Proponer adenda
					</button>
				)}
			</div>

			{amendments.length === 0 ? (
				<p className="m-0 rounded-control bg-fondo p-4 text-sm text-texto-secundario">
					Aún no se han propuesto adendas para este proyecto.
				</p>
			) : (
				<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
					{amendments.map((am) => {
						const meta = getAmendmentMeta(am.id)
						const sigCount = am.signatures.length
						const reqCount = am.required_signers.length
						return (
							<Link
								key={am.id.toString()}
								to={`/p/${pid.toString()}/a/${am.id.toString()}`}
								className="flex min-w-0 flex-col gap-2.5 rounded-panel border border-borde bg-fondo p-4 text-texto no-underline transition hover:border-foco/50 hover:bg-superficie"
							>
								<div className="flex flex-wrap items-center justify-between gap-2">
									<span className="font-etiqueta text-xs font-semibold text-texto-secundario">
										Adenda #{am.id.toString()}
									</span>
									<span
										className={`rounded-control px-2.5 py-0.5 text-xs font-semibold ${
											am.executed
												? "bg-exito-fondo text-exito-texto"
												: "bg-revision-fondo text-revision-texto"
										}`}
									>
										{am.executed ? "Ejecutada" : "En curso"}
									</span>
								</div>

								<strong className="font-marca text-base leading-snug font-bold text-texto">
									{meta?.title || `Adenda #${am.id.toString()}`}
								</strong>

								{meta?.rationale && (
									<p className="m-0 text-sm text-texto-secundario">
										{meta.rationale}
									</p>
								)}

								<div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-borde pt-2 text-xs text-texto-secundario tabular-nums">
									<span>
										Firmas:{" "}
										<strong className="text-texto">
											{sigCount}/{reqCount}
										</strong>{" "}
										· Fondeo:{" "}
										<strong className="text-texto">
											{formatUsdc(am.funded_so_far, { compact: true })}
										</strong>{" "}
										/ {formatUsdc(am.required_funding, { compact: true })}
									</span>
									<span
										className={`${enlaceAccion} min-h-0 text-xs text-texto`}
									>
										{am.executed ? "Ver detalle" : "Ir a aprobar"} →
									</span>
								</div>
							</Link>
						)
					})}
				</div>
			)}
		</section>
	)
}
