import { paymentAssetSymbol } from "@stellar-scaffold/app-lib"
import { useQueries } from "@tanstack/react-query"
import { formatUsdc } from "../../../lib/adenda-format"
import { type Room, type RoomSummary, roomApi } from "../room-api"

export function formatoMontoSala(monto: bigint) {
	return `${formatUsdc(monto, { compact: true }).replace("$", "")} ${paymentAssetSymbol}`
}

export function useFinanzasSalas(userId: string, proyectos?: RoomSummary[]) {
	const visibles =
		proyectos?.filter(({ role }) => role === "business" || role === "client") ??
		[]
	const registrados = visibles.filter(
		({ chain_project_id }) => chain_project_id,
	)
	const consultas = useQueries({
		queries: registrados.map(({ project_id }) => ({
			queryKey: ["room", userId, project_id],
			queryFn: () =>
				roomApi<Room>(`/api/rooms/${encodeURIComponent(project_id)}`),
			staleTime: 15_000,
		})),
	})
	const salas = consultas.flatMap(({ data }) => (data ? [data] : []))
	const conFondos = salas.flatMap((sala) => {
		const presupuesto = sala.dashboard?.budget
		const asegurado = sala.dashboard?.funded
		if (presupuesto == null || asegurado == null) return []
		return [
			{
				sala,
				presupuesto: BigInt(presupuesto),
				asegurado: BigInt(asegurado),
				pagado: sala.deliverables.reduce(
					(total, nodo) =>
						nodo.amount && nodo.status?.toLowerCase() === "released"
							? total + BigInt(nodo.amount)
							: total,
					0n,
				),
			},
		]
	})
	const pendientes = consultas.some((consulta) => consulta.isPending)
	const tieneTotales =
		proyectos?.length === 0 ||
		(visibles.length > 0 && (registrados.length === 0 || conFondos.length > 0))
	return {
		salas,
		conFondos,
		pendientes,
		tieneTotales,
		parcial: !pendientes && conFondos.length < registrados.length,
		asegurado: conFondos.reduce((total, item) => total + item.asegurado, 0n),
		comprometido: conFondos.reduce(
			(total, item) => total + item.presupuesto,
			0n,
		),
		pagado: conFondos.reduce((total, item) => total + item.pagado, 0n),
		porFondear: salas.reduce((total, { pendingAmendment }) => {
			if (!pendingAmendment?.requiredFunding) return total
			const faltante =
				BigInt(pendingAmendment.requiredFunding) -
				BigInt(pendingAmendment.fundedAmount ?? "0")
			return faltante > 0n ? total + faltante : total
		}, 0n),
	}
}
