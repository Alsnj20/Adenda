import { useQueries } from "@tanstack/react-query"
import { useWallet } from "../../../hooks/useWallet"
import { type Room, roomApi } from "../room-api"
import { useProyectosSala } from "../secciones/ProyectosSala"
import { derivarRolEfectivo, type RolEfectivo } from "./modeloRol"

export function useRolEfectivo(
	userId: string,
	esAdmin: boolean,
): { rol: RolEfectivo; cargando: boolean } {
	const consulta = useProyectosSala(userId)
	const roles = consulta.data?.projects.map((p) => p.role) ?? []
	return { rol: derivarRolEfectivo(roles, esAdmin), cargando: consulta.isPending }
}

export function useSalasRol(userId: string) {
	const consulta = useProyectosSala(userId)
	const { address } = useWallet()
	const proyectos = consulta.data?.projects ?? []
	const consultas = useQueries({
		queries: proyectos.map(({ project_id }) => ({
			queryKey: ["room", userId, project_id],
			queryFn: () => roomApi<Room>(`/api/rooms/${encodeURIComponent(project_id)}`),
			staleTime: 15_000,
		})),
	})
	const salas = consultas.flatMap(({ data }) => (data ? [data] : []))
	const wallets = [
		...new Set([...(address ? [address] : []), ...salas.flatMap((s) => s.wallets)]),
	]
	return {
		proyectos,
		salas,
		wallets,
		cargando: consulta.isPending || consultas.some((c) => c.isPending),
		error: consulta.error?.message,
	}
}
