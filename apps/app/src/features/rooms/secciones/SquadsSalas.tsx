import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Link } from "react-router-dom"
import { shortAddr } from "../../../lib/adenda-format"
import { campo, enlaceAccion, panel } from "../../../styles/controles"
import { TarjetaIntegrante } from "../../empresa/TarjetaIntegrante"
import { type Room, roomApi } from "../room-api"
import { ActionMessage } from "../room-ui"
import {
	CabeceraSeccion,
	SeleccionarProyecto,
	SinProyectos,
} from "./PanelSeccion"
import { rolesProyecto, useProyectosSala } from "./ProyectosSala"

export function SquadsSalas({ userId }: { userId: string }) {
	const consulta = useProyectosSala(userId)
	const [seleccion, setSeleccion] = useState("")
	const [busqueda, setBusqueda] = useState("")
	const [rol, setRol] = useState("")
	const proyectos = consulta.data?.projects
	const disponibles =
		proyectos?.filter(
			(proyecto) => proyecto.role === "business" || proyecto.role === "client",
		) ?? []
	const proyecto =
		disponibles.find((item) => item.project_id === seleccion) ?? disponibles[0]
	const proyectoId = proyecto?.project_id
	const sala = useQuery({
		queryKey: ["room", userId, proyectoId],
		queryFn: () =>
			roomApi<Room>(`/api/rooms/${encodeURIComponent(proyectoId ?? "")}`),
		enabled: Boolean(proyectoId),
	})
	const miembros = sala.data?.members
	const texto = busqueda.trim().toLocaleLowerCase("es")
	const visibles = miembros?.filter(
		(miembro) =>
			(!rol || miembro.role === rol) &&
			(miembro.email.toLocaleLowerCase("es").includes(texto) ||
				miembro.wallets.some((wallet) => wallet.toLowerCase().includes(texto))),
	)

	return (
		<div className="grid gap-6">
			<CabeceraSeccion
				titulo="Squads"
				descripcion="Consulta quién forma parte del equipo y qué rol tiene en cada proyecto."
			/>
			<ActionMessage error={consulta.error?.message} />
			{consulta.isPending && (
				<p role="status" className="m-0 text-sm text-texto-secundario">
					Cargando proyectos…
				</p>
			)}
			{proyectos?.length === 0 && (
				<SinProyectos descripcion="Crea un proyecto para invitar al cliente, proveedores y árbitro. El equipo aparecerá aquí cuando acepte las invitaciones." />
			)}
			{Boolean(proyectos?.length) && !proyecto && (
				<p className={`${panel} m-0 text-sm text-texto-secundario`}>
					La lista de participantes está disponible para la empresa y el cliente
					de cada proyecto.
				</p>
			)}
			{proyecto && (
				<section
					className={`${panel} grid gap-4`}
					aria-labelledby="equipo-proyecto-titulo"
				>
					<div className="flex flex-wrap items-end justify-between gap-3">
						<SeleccionarProyecto
							proyectos={disponibles}
							proyecto={proyecto}
							alCambiar={setSeleccion}
						/>
						<Link
							className={`${enlaceAccion} text-texto`}
							to={`/rooms/${proyecto.project_id}`}
						>
							{proyecto.role === "business" && proyecto.status === "draft"
								? "Gestionar invitaciones"
								: "Ver proyecto"}{" "}
							<span aria-hidden="true">→</span>
						</Link>
					</div>
					<h2
						id="equipo-proyecto-titulo"
						className="m-0 font-marca text-xl font-semibold"
					>
						Integrantes
					</h2>
					<ActionMessage error={sala.error?.message} />
					{sala.isPending && (
						<p role="status" className="m-0 text-sm text-texto-secundario">
							Cargando integrantes…
						</p>
					)}
					{miembros?.length === 0 && (
						<p className="m-0 text-sm text-texto-secundario">
							Aún no hay participantes confirmados.
						</p>
					)}
					{Boolean(miembros?.length) && (
						<>
							<div className="flex flex-wrap gap-2">
								<input
									type="search"
									className={`${campo} max-w-96 flex-[1_1_12rem]`}
									aria-label="Buscar por correo o wallet"
									placeholder="Buscar por correo o wallet…"
									value={busqueda}
									onChange={(evento) => setBusqueda(evento.target.value)}
								/>
								<select
									className={campo}
									aria-label="Filtrar por rol"
									value={rol}
									onChange={(evento) => setRol(evento.target.value)}
								>
									<option value="">Todos los roles</option>
									{Object.entries(rolesProyecto).map(([valor, etiqueta]) => (
										<option key={valor} value={valor}>
											{etiqueta}
										</option>
									))}
								</select>
							</div>
							{visibles?.length === 0 && (
								<p className="m-0 text-sm text-texto-secundario">
									Ningún integrante coincide con los filtros.
								</p>
							)}
							<ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
								{visibles?.map((miembro) => (
									<li key={miembro.userId} className="min-w-0">
										<TarjetaIntegrante
											nombre={miembro.email}
											detalle={
												miembro.wallets.map(shortAddr).join(" · ") ||
												"Sin wallet vinculada"
											}
											rol={rolesProyecto[miembro.role]}
										/>
									</li>
								))}
							</ul>
						</>
					)}
				</section>
			)}
		</div>
	)
}
