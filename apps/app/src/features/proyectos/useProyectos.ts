import { useQuery } from "@tanstack/react-query"
import {
	type Amendment,
	type Project,
	type ProjectDashboard,
	getAdendaConfig,
	getAmendment,
	getDashboard,
	getProject,
	getProjectCount,
} from "../../lib/adenda-client"

export interface ProyectoListado {
	id: bigint
	proyecto: Project
	tablero: ProjectDashboard
	adenda: Amendment | undefined
}

export function useProyectos() {
	const config = getAdendaConfig()
	const configurado = Boolean(config.adendaContractId)
	const consulta = useQuery({
		queryKey: ["adenda", "all-projects", config.adendaContractId],
		enabled: configurado,
		refetchInterval: 15_000,
		queryFn: async () => {
			const cantidad = await getProjectCount()
			const resultados = await Promise.allSettled(
				Array.from({ length: Number(cantidad) }, (_, indice) =>
					cargarProyecto(BigInt(indice + 1)),
				),
			)
			const proyectos = resultados.flatMap((resultado) =>
				resultado.status === "fulfilled" ? [resultado.value] : [],
			)
			const omitidos = resultados.length - proyectos.length
			const primero = resultados[0]
			if (!proyectos.length && primero?.status === "rejected") {
				throw primero.reason
			}
			return { proyectos, omitidos }
		},
	})
	return { consulta, configurado }
}

async function cargarProyecto(id: bigint): Promise<ProyectoListado> {
	const [proyecto, tablero] = await Promise.all([
		getProject(id),
		getDashboard(id),
	])
	let adenda: Amendment | undefined
	if (!proyecto.cancelled && proyecto.pending_amendment_id) {
		adenda = await getAmendment(id, proyecto.pending_amendment_id)
	} else if (
		!proyecto.cancelled &&
		proyecto.pending_amendment_id === undefined
	) {
		// Los contratos anteriores no exponen el ID de la adenda pendiente.
		const adendas = await Promise.all(
			Array.from({ length: Number(proyecto.amendment_count) }, (_, indice) =>
				getAmendment(id, BigInt(indice + 1)),
			),
		)
		adenda = adendas.find((item) => !item.executed)
	}
	return {
		id,
		proyecto,
		tablero,
		adenda: adenda?.executed ? undefined : adenda,
	}
}
