import { type FormEvent, type RefObject, useState } from "react"
import {
	botonPrimario,
	botonSecundario,
	campo,
	panel,
} from "../../styles/controles"
import { crearBorradoresMitadMitad, type NodeDraft } from "./modelo"

const entradaBase = `${campo} w-full text-base sm:text-sm disabled:cursor-default disabled:bg-fondo disabled:text-texto-secundario user-invalid:border-riesgo-texto user-invalid:bg-riesgo-fondo`
const entradaMono = `${entradaBase} font-etiqueta text-[0.875rem]`

interface Props {
	headingRef: RefObject<HTMLHeadingElement | null>
	createdProjectId: bigint
	nodeDrafts: NodeDraft[]
	addingNodes: boolean
	progressMsg: string | null
	onAddDraftRow: () => void
	onRemoveDraftRow: (index: number) => void
	onUpdateDraft: (index: number, patch: Partial<NodeDraft>) => void
	onReplaceDrafts: (drafts: NodeDraft[]) => void
	onSkip: () => void
	onSubmit: (e: FormEvent<HTMLFormElement>) => void
}

export function PasoEntregables({
	headingRef,
	createdProjectId,
	nodeDrafts,
	addingNodes,
	progressMsg,
	onAddDraftRow,
	onRemoveDraftRow,
	onUpdateDraft,
	onReplaceDrafts,
	onSkip,
	onSubmit,
}: Props) {
	const pendientes = nodeDrafts.filter((d) => d.createdNodeId == null).length
	const [total5050, setTotal5050] = useState("")
	const [payee5050, setPayee5050] = useState("")
	const [error5050, setError5050] = useState<string | null>(null)

	const aplicarMitadMitad = () => {
		try {
			onReplaceDrafts(crearBorradoresMitadMitad(total5050, payee5050))
			setError5050(null)
		} catch (err) {
			setError5050(err instanceof Error ? err.message : "Monto inválido.")
		}
	}

	return (
		<form
			onSubmit={onSubmit}
			className={`${panel} grid min-w-0 gap-4 md:p-6`}
			aria-labelledby="paso-2-titulo"
		>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2
						id="paso-2-titulo"
						ref={headingRef}
						tabIndex={-1}
						className="m-0 font-marca text-xl leading-snug font-bold text-texto"
					>
						Paso 2 · Entregables del Proyecto #{createdProjectId.toString()}
					</h2>
					<p className="mt-1 mb-0 text-sm text-texto-secundario">
						Los nodos se registran secuencialmente on-chain con{" "}
						<code className="rounded-control border border-borde bg-fondo px-1.5 py-0.5 font-etiqueta text-xs text-texto">
							add_node
						</code>{" "}
						(IDs 1, 2, 3…).
					</p>
				</div>
				<button
					type="button"
					className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
					onClick={onAddDraftRow}
					disabled={addingNodes}
				>
					+ Agregar nodo
				</button>
			</div>

			<section
				aria-label="Plantilla esquema 50/50"
				className="grid gap-3 rounded-panel border border-borde bg-fondo p-4"
			>
				<div>
					<strong className="font-marca text-base text-texto">
						Esquema 50/50
					</strong>
					<p className="mt-1 mb-0 text-sm text-texto-secundario">
						Crea dos nodos vinculados: anticipo del 50% (sin dependencias) más
						entrega del 50% restante (depende del nodo 1, así no se libera sin
						el anticipo). La división es exacta en stroops: el anticipo redondea
						hacia abajo y la entrega absorbe el resto.
					</p>
				</div>
				<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
					<div className="flex min-w-0 flex-col gap-1">
						<label
							className="text-sm font-semibold text-texto"
							htmlFor="plantilla-5050-total"
						>
							Monto total (USDC)
						</label>
						<input
							id="plantilla-5050-total"
							type="text"
							inputMode="decimal"
							className={entradaBase}
							value={total5050}
							onChange={(e) => setTotal5050(e.target.value)}
							placeholder="8000"
							disabled={addingNodes}
						/>
					</div>
					<div className="flex min-w-0 flex-col gap-1">
						<label
							className="text-sm font-semibold text-texto"
							htmlFor="plantilla-5050-payee"
						>
							Proveedor / Payee (G…)
						</label>
						<input
							id="plantilla-5050-payee"
							type="text"
							className={entradaMono}
							value={payee5050}
							onChange={(e) => setPayee5050(e.target.value)}
							placeholder="G..."
							autoCorrect="off"
							autoCapitalize="none"
							spellCheck={false}
							disabled={addingNodes}
						/>
					</div>
				</div>
				{error5050 && (
					<p className="m-0 text-sm font-medium text-riesgo-texto" role="alert">
						{error5050}
					</p>
				)}
				<div>
					<button
						type="button"
						className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
						onClick={aplicarMitadMitad}
						disabled={addingNodes}
					>
						Aplicar esquema 50/50
					</button>
				</div>
			</section>

			{progressMsg && (
				<div
					className="rounded-panel border border-exito-texto/20 bg-exito-fondo px-4 py-3 text-sm font-medium text-exito-texto"
					role="status"
				>
					{progressMsg}
				</div>
			)}

			<div className="grid gap-4">
				{nodeDrafts.map((draft, idx) => {
					const isDone = draft.createdNodeId != null
					const prefijo = `nodo-${idx}`
					const numero = idx + 1

					return (
						<article
							key={
								draft.createdNodeId != null
									? `chain-${draft.createdNodeId}`
									: `local-${draft.localId}`
							}
							className="grid gap-3 rounded-panel border border-borde bg-fondo p-4"
						>
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="flex flex-wrap items-center gap-2">
									<strong className="font-marca text-base text-texto">
										Nodo #{numero}
									</strong>
									{isDone && (
										<span className="inline-flex items-center rounded-control bg-exito-fondo px-2.5 py-1 text-xs font-semibold text-exito-texto">
											Registrado (#{draft.createdNodeId?.toString()})
										</span>
									)}
								</div>
								{!isDone && nodeDrafts.length > 1 && (
									<button
										type="button"
										className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-control border border-transparent bg-riesgo-fondo px-3 py-1 text-sm font-semibold text-riesgo-texto hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55"
										aria-label={`Quitar Nodo #${numero}`}
										onClick={() => onRemoveDraftRow(idx)}
										disabled={addingNodes}
									>
										Quitar
									</button>
								)}
							</div>

							<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
								<div className="flex min-w-0 flex-col gap-1">
									<label
										className="text-sm font-semibold text-texto"
										htmlFor={`${prefijo}-titulo`}
									>
										Título (off-chain)
									</label>
									<input
										id={`${prefijo}-titulo`}
										name={`${prefijo}-titulo`}
										type="text"
										className={entradaBase}
										value={draft.title}
										onChange={(e) =>
											onUpdateDraft(idx, { title: e.target.value })
										}
										placeholder="Ej. Datos, Diseño UI..."
										disabled={isDone || addingNodes}
									/>
								</div>

								<div className="flex min-w-0 flex-col gap-1">
									<label
										className="text-sm font-semibold text-texto"
										htmlFor={`${prefijo}-payee`}
									>
										Proveedor / Payee (G…){" "}
										<span className="text-riesgo-texto" aria-hidden="true">
											*
										</span>
									</label>
									<input
										id={`${prefijo}-payee`}
										name={`${prefijo}-payee`}
										type="text"
										className={entradaMono}
										value={draft.payee}
										onChange={(e) =>
											onUpdateDraft(idx, { payee: e.target.value })
										}
										placeholder="G..."
										autoCorrect="off"
										autoCapitalize="none"
										spellCheck={false}
										required
										disabled={isDone || addingNodes}
									/>
								</div>

								<div className="flex min-w-0 flex-col gap-1">
									<label
										className="text-sm font-semibold text-texto"
										htmlFor={`${prefijo}-monto`}
									>
										Monto (USDC){" "}
										<span className="text-riesgo-texto" aria-hidden="true">
											*
										</span>
									</label>
									<input
										id={`${prefijo}-monto`}
										name={`${prefijo}-monto`}
										type="text"
										inputMode="decimal"
										className={entradaBase}
										value={draft.amountUsdc}
										onChange={(e) =>
											onUpdateDraft(idx, { amountUsdc: e.target.value })
										}
										placeholder="4000"
										required
										disabled={isDone || addingNodes}
									/>
								</div>

								<div className="flex min-w-0 flex-col gap-1">
									<label
										className="text-sm font-semibold text-texto"
										htmlFor={`${prefijo}-fecha`}
									>
										Fecha límite{" "}
										<span className="text-riesgo-texto" aria-hidden="true">
											*
										</span>
									</label>
									<input
										id={`${prefijo}-fecha`}
										name={`${prefijo}-fecha`}
										type="date"
										className={entradaBase}
										value={draft.deadlineDate}
										onChange={(e) =>
											onUpdateDraft(idx, { deadlineDate: e.target.value })
										}
										required
										disabled={isDone || addingNodes}
									/>
								</div>

								<div className="flex min-w-0 flex-col gap-1 md:col-span-2">
									<label
										className="text-sm font-semibold text-texto"
										htmlFor={`${prefijo}-deps`}
									>
										Dependencias (IDs separados por coma)
									</label>
									<input
										id={`${prefijo}-deps`}
										name={`${prefijo}-deps`}
										type="text"
										className={entradaMono}
										value={draft.dependenciesCsv}
										onChange={(e) =>
											onUpdateDraft(idx, { dependenciesCsv: e.target.value })
										}
										placeholder="Ej. 1, 2 (vacío si raíz)"
										autoCorrect="off"
										autoCapitalize="none"
										spellCheck={false}
										disabled={isDone || addingNodes}
									/>
								</div>
							</div>
						</article>
					)
				})}
			</div>

			<div className="flex flex-col-reverse gap-2 border-t border-borde pt-3 md:flex-row md:items-center md:justify-between">
				<button
					type="button"
					className={`${botonSecundario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
					onClick={onSkip}
					disabled={addingNodes}
				>
					Omitir por ahora
				</button>
				<button
					type="submit"
					className={`${botonPrimario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
					disabled={addingNodes}
				>
					{addingNodes
						? "Registrando entregables..."
						: `Registrar ${pendientes} entregable(s) en Stellar →`}
				</button>
			</div>
		</form>
	)
}
