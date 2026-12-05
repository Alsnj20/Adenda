import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "react-router-dom"
import { ModalNuevoProyecto } from "../proyectos/ModalNuevoProyecto"
import { roomApi } from "./room-api"
import { useRoomAction } from "./room-ui"

type SolicitudEmpresa = { status: "approved" | null }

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
