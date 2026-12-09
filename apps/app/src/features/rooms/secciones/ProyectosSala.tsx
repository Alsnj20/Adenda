import { useQuery } from "@tanstack/react-query"
import { Link } from "react-router-dom"
import { enlaceAccion } from "../../../styles/controles"
import { IndicadoresProyectos } from "../../proyectos/ResumenProyectos"
import { MarcoTarjetaProyecto } from "../../proyectos/TarjetaProyecto"
import { type RoomSummary, roomApi } from "../room-api"

export const estadosProyecto = {
	draft: "Borrador",
	active: "Activo",
	completed: "Cerrado",
	cancelled: "Cancelado",
}

const coloresEstado = {
	draft: "bg-revision-fondo text-revision-texto",
	active: "bg-exito-fondo text-exito-texto",
	completed: "bg-fondo text-texto-secundario",
	cancelled: "bg-riesgo-fondo text-riesgo-texto",
}

export const rolesProyecto = {
	business: "Empresa",
	client: "Cliente",
	provider: "Proveedor",
	arbiter: "Árbitro",
	operator: "Operador",
}

export function useProyectosSala(userId: string) {
	return useQuery({
		queryKey: ["rooms", userId],
		queryFn: () => roomApi<{ projects: RoomSummary[] }>("/api/projects"),
	})
}

export function IndicadoresSalas({ proyectos }: { proyectos?: RoomSummary[] }) {
	return (
		<IndicadoresProyectos
			etiqueta="Resumen de tus proyectos"
			indicadores={[
				{
					titulo: "Total de proyectos",
					valor: proyectos?.length ?? "—",
					detalle: "Propios y por invitación",
				},
				{
					titulo: "En curso",
					valor:
						proyectos?.filter((proyecto) => proyecto.status === "active")
							.length ?? "—",
					detalle: "Ya activados en Stellar",
				},
				{
					titulo: "Borradores",
					valor:
						proyectos?.filter((proyecto) => proyecto.status === "draft")
							.length ?? "—",
					detalle: "Pendientes de activar",
				},
			]}
		/>
	)
}

export function TarjetaSala({ proyecto }: { proyecto: RoomSummary }) {
	const propio = proyecto.role === "business"
	return (
		<MarcoTarjetaProyecto
			nombre={proyecto.name}
			detalle={[
				proyecto.role && !propio && rolesProyecto[proyecto.role],
				proyecto.chain_project_id && `Stellar #${proyecto.chain_project_id}`,
			]
				.filter(Boolean)
				.join(" · ")}
			estado={estadosProyecto[proyecto.status]}
			claseEstado={coloresEstado[proyecto.status]}
			insignia={
				propio && (
					<span className="rounded-control bg-navegacion px-2 py-1 text-xs font-semibold text-texto-inverso">
						Propio
					</span>
				)
			}
			acciones={
				<Link
					className={`${enlaceAccion} ms-auto text-texto no-underline`}
					to={`/rooms/${proyecto.project_id}`}
				>
					{propio && proyecto.status === "draft"
						? "Configurar proyecto"
						: "Ver proyecto"}{" "}
					<span aria-hidden="true">→</span>
				</Link>
			}
		/>
	)
}
