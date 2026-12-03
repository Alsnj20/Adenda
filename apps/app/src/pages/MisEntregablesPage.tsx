import { useState } from "react"
import { Link } from "react-router-dom"
import { TarjetaEntregableProveedor } from "../features/subcontratista/TarjetaEntregableProveedor"
import { useSubcontratista } from "../features/subcontratista/useSubcontratista"
import { shortAddr } from "../lib/adenda-format"
import { botonSecundario, panel } from "../styles/controles"

type PestanaEntregable = "pendientes" | "revision" | "listos"

export default function MisEntregablesPage() {
	const sub = useSubcontratista()
	const [pestana, setPestana] = useState<PestanaEntregable>("pendientes")

	const filtrados = sub.entregables.filter(({ nodo }) => {
		if (pestana === "pendientes") {
			return nodo.status === "Draft" || nodo.status === "Funded"
		}
		if (pestana === "revision") {
			return nodo.status === "Delivered" || nodo.status === "Disputed"
		}
		return nodo.status === "Approved" || nodo.status === "Released"
	})

	return (
		<div className="grid gap-6 text-texto">
			<header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
				<div>
					<span className="font-etiqueta text-xs font-semibold tracking-wider text-texto-secundario uppercase">
						Subcontratista · Ejecución
					</span>
					<h1 className="m-0 font-marca text-[clamp(1.85rem,3.5vw,2.5rem)] leading-tight font-medium">
						Mis entregables
					</h1>
					<p className="m-0 mt-1 text-sm text-texto-secundario">
						Verifica si el depósito está asegurado, sube tu evidencia y pide
						revisión on-chain (<code>submit_delivery</code>).
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{sub.proveedoresDisponibles.length > 1 && (
						<select
							aria-label="Seleccionar proveedor"
							className="min-h-11 rounded-control border border-borde bg-superficie px-3 py-2 font-etiqueta text-xs text-texto"
							value={sub.proveedorActivo}
							onChange={(e) => sub.setProveedorElegido(e.target.value)}
						>
							{sub.proveedoresDisponibles.map((dir) => (
								<option key={dir} value={dir}>
									Proveedor {shortAddr(dir)}
								</option>
							))}
						</select>
					)}
					<Link to="/subcontratista" className={botonSecundario}>
						Volver al resumen
					</Link>
				</div>
			</header>

			<div
				className="flex flex-wrap gap-2"
				role="tablist"
				aria-label="Filtrar mis entregables"
			>
				{(
					[
						["pendientes", "Pendientes"],
						["revision", "En revisión"],
						["listos", "Listos / Pagados"],
					] as [PestanaEntregable, string][]
				).map(([clave, etiqueta]) => (
					<button
						key={clave}
						type="button"
						role="tab"
						aria-selected={pestana === clave}
						onClick={() => setPestana(clave)}
						className={`min-h-10 cursor-pointer rounded-control border px-3 py-1.5 text-sm font-semibold ${
							pestana === clave
								? "border-navegacion bg-navegacion text-texto-inverso"
								: "border-borde bg-superficie text-texto hover:bg-fondo"
						}`}
					>
						{etiqueta}
					</button>
				))}
			</div>

			{filtrados.length === 0 ? (
				<p className={`${panel} m-0 text-sm text-texto-secundario`}>
					No tienes entregables en esta pestaña.
				</p>
			) : (
				<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
					{filtrados.map((item) => {
						const clave = `deliver-${item.proyectoId.toString()}-${item.nodo.id.toString()}`
						return (
							<TarjetaEntregableProveedor
								key={clave}
								item={item}
								esWalletPropia={sub.esWalletPropia}
								ocupado={sub.accionEnCurso === clave}
								onEntregar={(nota, evidenciaUri) =>
									sub.entregarNodo(
										item.proyectoId,
										item.nodo.id,
										nota,
										evidenciaUri,
									)
								}
							/>
						)
					})}
				</div>
			)}
		</div>
	)
}
