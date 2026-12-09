import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "react-router-dom"
import { botonPrimario, botonSecundario, panel } from "../../styles/controles"
import { ModalNuevoProyecto } from "../proyectos/ModalNuevoProyecto"
import { roomApi } from "./room-api"
import { ActionMessage, useRoomAction } from "./room-ui"

type EstadoEmpresa = "pending" | "approved" | "rejected"
type SolicitudEmpresa = { status: EstadoEmpresa | null }

const estados = {
	pending: {
		titulo: "Solicitud en revisión",
		descripcion: "El equipo de Adenda todavía está revisando tu solicitud.",
	},
	rejected: {
		titulo: "Solicitud rechazada",
		descripcion:
			"La creación de proyectos sigue sin habilitarse para tu cuenta. Puedes participar en proyectos por invitación.",
	},
}

export function useEstadoEmpresa(userId: string) {
	return useQuery({
		queryKey: ["mi-solicitud-empresa", userId],
		queryFn: () => roomApi<SolicitudEmpresa>("/api/business-applications"),
	})
}

export function NuevoProyectoEmpresa({ userId }: { userId: string }) {
	const navegar = useNavigate()
	const queryClient = useQueryClient()
	const action = useRoomAction()

	return (
		<ModalNuevoProyecto
			ocupado={action.busy}
			error={action.error}
			alCrear={(nombre) =>
				void action.run(async () => {
					const { projectId } = await roomApi<{ projectId: string }>(
						"/api/rooms",
						{ name: nombre },
					)
					await queryClient.invalidateQueries({ queryKey: ["rooms", userId] })
					await navegar(`/rooms/${projectId}`)
				})
			}
		/>
	)
}

export function AccesoEmpresa({
	userId,
	solicitud,
}: {
	userId: string
	solicitud: ReturnType<typeof useEstadoEmpresa>
}) {
	const queryClient = useQueryClient()
	const action = useRoomAction()
	const queryKey = ["mi-solicitud-empresa", userId] as const
	const estado = solicitud.data?.status
	const detalle =
		estado === "pending" || estado === "rejected" ? estados[estado] : undefined

	return (
		<section
			id="acceso-empresa"
			className={`${panel} grid scroll-mt-4 content-start gap-4`}
			aria-labelledby="titulo-acceso-empresa"
		>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="grid gap-1">
					<span className="font-etiqueta text-[11px] tracking-wider text-texto-secundario uppercase">
						Permisos
					</span>
					<h2
						id="titulo-acceso-empresa"
						className="m-0 font-marca text-lg font-normal text-texto"
					>
						Cuenta de empresa
					</h2>
				</div>
				{estado === "approved" && (
					<span className="rounded-control bg-exito-fondo px-2.5 py-0.5 text-xs text-exito-texto">
						Aprobada
					</span>
				)}
				{estado === "pending" && (
					<span className="rounded-control bg-revision-fondo px-2.5 py-0.5 text-xs text-revision-texto">
						En revisión
					</span>
				)}
				{estado === "rejected" && (
					<span className="rounded-control bg-riesgo-fondo px-2.5 py-0.5 text-xs text-riesgo-texto">
						Rechazada
					</span>
				)}
			</div>
			{estado !== "approved" && (
				<ActionMessage error={action.error} notice={action.notice} />
			)}
			{solicitud.isPending ? (
				<p className="m-0 text-sm text-texto-secundario" role="status">
					Consultando tu cuenta de empresa…
				</p>
			) : solicitud.isError ? (
				<>
					<p className="m-0 text-sm text-texto-secundario" role="alert">
						No pudimos consultar tu cuenta de empresa.
					</p>
					<button
						className={`${botonSecundario} w-fit bg-fondo-niebla`}
						type="button"
						disabled={solicitud.isFetching}
						onClick={() => void solicitud.refetch()}
					>
						Volver a consultar
					</button>
				</>
			) : estado === "approved" ? (
				<p className="m-0 text-sm text-texto-secundario" role="status">
					Tu cuenta está habilitada para crear proyectos, definir alcances y
					gestionar pagos como Empresa.
				</p>
			) : detalle ? (
				<div className="grid gap-3" role="status">
					<p className="m-0 text-sm text-texto-secundario">
						{detalle.descripcion}
					</p>
					{estado === "pending" && (
						<button
							className="inline-flex min-h-9 w-fit cursor-pointer items-center gap-1.5 rounded-control border-0 bg-fondo-niebla px-3.5 py-1.5 text-xs font-normal text-texto hover:bg-borde/60"
							type="button"
							disabled={solicitud.isFetching}
							onClick={() => void solicitud.refetch()}
						>
							<span
								aria-hidden="true"
								className={`text-base leading-none ${solicitud.isFetching ? "motion-safe:animate-spin" : ""}`}
							>
								↻
							</span>
							{solicitud.isFetching ? "Consultando…" : "Actualizar estado"}
						</button>
					)}
				</div>
			) : (
				<>
					<p className="m-0 text-sm text-texto-secundario">
						Cuando aprueben tu solicitud, podrás crear proyectos como Empresa.
					</p>
					<button
						className={`${botonPrimario} w-fit max-w-full whitespace-normal`}
						type="button"
						disabled={action.busy}
						onClick={() =>
							void action.run(async () => {
								const resultado = await roomApi<SolicitudEmpresa>(
									"/api/business-applications",
									{},
								)
								queryClient.setQueryData(queryKey, resultado)
							})
						}
					>
						{action.busy ? "Enviando solicitud…" : "Solicitar acceso"}
					</button>
				</>
			)}
		</section>
	)
}
