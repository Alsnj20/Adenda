import { type FormEvent, useState } from "react"
import { Link } from "react-router-dom"
import { useNotification } from "../../hooks/useNotification"
import { useAllProjectsMeta } from "../../hooks/useProjectMeta"
import { botonSecundario, campo, panel } from "../../styles/controles"
import type { DestinoRetiroLocal } from "../perspectiva/modelo"
import { usePerspectiva } from "../perspectiva/usePerspectiva"
import type { ProyectoListado } from "../proyectos/useProyectos"

export function SeccionDestinosAvisos({
	proyectos,
}: {
	proyectos: ProyectoListado[]
}) {
	const { getMeta } = useAllProjectsMeta()
	const { addNotification } = useNotification()
	const {
		destinos,
		agregarDestino,
		eliminarDestino,
		avisos,
		guardarAvisos,
		archivados,
		alternarArchivado,
	} = usePerspectiva()

	const [etiqueta, setEtiqueta] = useState("")
	const [detalle, setDetalle] = useState("")
	const [tipo, setTipo] = useState<DestinoRetiroLocal["tipo"]>("banco")

	function crearDestino(evento: FormEvent<HTMLFormElement>) {
		evento.preventDefault()
		if (!etiqueta.trim() || !detalle.trim()) {
			addNotification(
				"Completa nombre y cuenta/detalle del destino.",
				"warning",
			)
			return
		}
		agregarDestino({
			etiqueta: etiqueta.trim(),
			detalle: detalle.trim(),
			tipo,
		})
		setEtiqueta("")
		setDetalle("")
		addNotification("Destino de retiro agregado localmente.", "success")
	}

	return (
		<>
			<section className={`${panel} grid gap-4`}>
				<h2 className="m-0 font-marca text-lg font-bold">Destinos de retiro</h2>
				<ul className="m-0 grid list-none gap-2 p-0 text-sm">
					{destinos.map((dest) => (
						<li
							key={dest.id}
							className="flex items-center justify-between gap-2 rounded-control border border-borde bg-fondo px-3 py-2"
						>
							<div>
								<p className="m-0 font-semibold">{dest.etiqueta}</p>
								<p className="m-0 text-xs text-texto-secundario">
									{dest.detalle} · {dest.tipo}
								</p>
							</div>
							<button
								type="button"
								onClick={() => eliminarDestino(dest.id)}
								className="cursor-pointer border-0 bg-transparent text-xs font-semibold text-riesgo-texto hover:underline"
							>
								Eliminar
							</button>
						</li>
					))}
				</ul>
				<form
					onSubmit={crearDestino}
					className="grid gap-2 border-0 border-t border-solid border-borde pt-3"
				>
					<div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
						<input
							className={campo}
							placeholder="Etiqueta (ej. BCP)"
							value={etiqueta}
							onChange={(e) => setEtiqueta(e.target.value)}
						/>
						<input
							className={campo}
							placeholder="Cuenta o número"
							value={detalle}
							onChange={(e) => setDetalle(e.target.value)}
						/>
						<select
							className={campo}
							value={tipo}
							onChange={(e) =>
								setTipo(e.target.value as DestinoRetiroLocal["tipo"])
							}
						>
							<option value="banco">Banco</option>
							<option value="billetera">Billetera</option>
							<option value="moneygram">MoneyGram</option>
						</select>
					</div>
					<button
						type="submit"
						className={`${botonSecundario} w-fit cursor-pointer`}
					>
						+ Añadir destino
					</button>
				</form>
			</section>

			<div className="grid gap-6">
				<section className={`${panel} grid gap-3`}>
					<h2 className="m-0 font-marca text-lg font-bold">Avisos</h2>
					{(
						[
							["depositos", "Depósitos recibidos en bóveda Bell"],
							["cambios", "Cambios y adendas por revisar o firmar"],
							["recordatorios", "Recordatorios de vencimientos y cobros"],
						] as const
					).map(([clave, texto]) => (
						<label
							key={clave}
							className="flex cursor-pointer items-center justify-between gap-3 py-1.5 text-sm"
						>
							<span>{texto}</span>
							<input
								type="checkbox"
								className="size-4 accent-violeta"
								checked={avisos[clave]}
								onChange={(e) =>
									guardarAvisos({ ...avisos, [clave]: e.target.checked })
								}
							/>
						</label>
					))}
					<p className="m-0 text-xs text-texto-secundario">
						Preferencias locales hasta conectar servicio de notificaciones.
					</p>
				</section>

				<section className={`${panel} grid gap-3`}>
					<h2 className="m-0 font-marca text-lg font-bold">
						Cierre y archivo de proyectos
					</h2>
					<p className="m-0 text-xs text-texto-secundario">
						La cancelación con reembolso on-chain se ejecuta únicamente con{" "}
						<code>cancel_project</code> (2-de-2 o Árbitro) dentro de cada
						proyecto. Aquí puedes archivar visualmente proyectos en tu Overview
						local.
					</p>
					{proyectos.length > 0 && (
						<ul className="m-0 grid list-none gap-2 p-0 text-xs">
							{proyectos.map((item) => {
								const pidStr = item.id.toString()
								const estaArchivado = archivados.includes(pidStr)
								return (
									<li
										key={pidStr}
										className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-borde bg-fondo px-3 py-2"
									>
										<span className="font-semibold">
											{getMeta(item.id)?.name || `Proyecto #${pidStr}`}
										</span>
										<div className="flex items-center gap-2">
											<button
												type="button"
												onClick={() => alternarArchivado(pidStr)}
												className="cursor-pointer rounded-control border border-borde bg-superficie px-2.5 py-1 text-xs font-semibold text-texto hover:bg-fondo"
											>
												{estaArchivado ? "Mostrar en Overview" : "Archivar"}
											</button>
											<Link
												to={`/p/${pidStr}`}
												className="font-semibold text-riesgo-texto no-underline hover:underline"
											>
												Cancelar on-chain →
											</Link>
										</div>
									</li>
								)
							})}
						</ul>
					)}
				</section>
			</div>
		</>
	)
}
