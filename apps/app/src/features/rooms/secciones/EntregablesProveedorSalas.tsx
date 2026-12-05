import { Link } from "react-router-dom"
import { botonPrimario, botonSecundario, panel } from "../../../styles/controles"
import { IndicadoresProyectos } from "../../proyectos/ResumenProyectos"
import {
	claseInsigniaEstado,
	etiquetaEstadoSala,
	formatoMontoAsset,
} from "../proyecto/modeloProyectoSala"
import { useSalasRol } from "../rol/useRolEfectivo"
import { ActionMessage } from "../room-ui"
import { formatoMontoSala } from "./FinanzasSalas"
import { CabeceraSeccion, SinProyectos } from "./PanelSeccion"

export function EntregablesProveedorSalas({ userId }: { userId: string }) {
	const { proyectos, salas, wallets, cargando, error } = useSalasRol(userId)

	const asignados = salas.flatMap((sala) =>
		sala.deliverables
			.filter((d) => !d.payee || wallets.length === 0 || wallets.includes(d.payee))
			.map((entregable) => ({ sala, entregable })),
	)

	const listosParaEntregar = asignados.filter(({ entregable }) =>
		["funded", "disputed"].includes(entregable.status.toLowerCase()),
	)
	const porCobrar = asignados.filter(
		({ entregable }) => entregable.status.toLowerCase() === "approved",
	)
	const cobrado = asignados.reduce(
		(acc, { entregable }) =>
			entregable.status.toLowerCase() === "released" && entregable.amount
				? acc + BigInt(entregable.amount)
				: acc,
		0n,
	)

	return (
		<div className="grid gap-6">
			<CabeceraSeccion
				titulo="Mis entregables"
				descripcion="Entregables asignados a tu wallet, estado de fondeo y cobros liberados."
			/>

			<IndicadoresProyectos
				etiqueta="Resumen de entregables"
				indicadores={[
					{
						titulo: "Listos para entregar",
						valor: listosParaEntregar.length,
						detalle: "Fondeados o devueltos",
					},
					{
						titulo: "Aprobados por cobrar",
						valor: porCobrar.length,
						detalle: "Esperando liberación de lote",
					},
					{
						titulo: "Cobrado",
						valor: formatoMontoSala(cobrado),
						detalle: "Pagos recibidos en Stellar",
					},
				]}
			/>

			<ActionMessage error={error} />

			{proyectos.length === 0 ? (
				<SinProyectos descripcion="Abre el enlace de la sala que te compartieron para ver tus entregables asignados." />
			) : (
				<section className={`${panel} grid gap-4`}>
					<h2 className="m-0 font-marca text-lg font-normal text-texto">
						Entregables asignados
					</h2>
					{cargando && asignados.length === 0 ? (
						<p role="status" className="m-0 text-sm text-texto-secundario">
							Cargando entregables…
						</p>
					) : asignados.length === 0 ? (
						<p className="m-0 text-sm text-texto-secundario">
							Aún no hay entregables activos asignados a tu wallet.
						</p>
					) : (
						<ul className="m-0 grid list-none divide-y divide-borde/60 p-0">
							{asignados.map(({ sala, entregable }) => {
								const status = entregable.status.toLowerCase()
								const puedeEntregar = status === "funded" || status === "disputed"
								const monto = entregable.amount
									? BigInt(entregable.amount)
									: null
								return (
									<li
										key={`${sala.projectId}-${entregable.id}`}
										className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
									>
										<div className="grid min-w-0 gap-1">
											<div className="flex flex-wrap items-center gap-2">
												<span className="font-etiqueta text-xs text-texto-secundario">
													#{entregable.id}
												</span>
												<strong className="font-medium text-texto">
													{entregable.title}
												</strong>
												<span
													className={`rounded-control px-2 py-0.5 text-xs ${claseInsigniaEstado(entregable.status)}`}
												>
													{etiquetaEstadoSala(entregable.status)}
												</span>
											</div>
											<span className="text-xs text-texto-secundario">
												{sala.name}
												{monto !== null &&
													` · ${formatoMontoAsset(monto, true)}`}
											</span>
										</div>
										<Link
											to={`/rooms/${sala.projectId}`}
											className={puedeEntregar ? botonPrimario : botonSecundario}
										>
											{puedeEntregar ? "Entregar →" : "Ver sala →"}
										</Link>
									</li>
								)
							})}
						</ul>
					)}
				</section>
			)}
		</div>
	)
}
