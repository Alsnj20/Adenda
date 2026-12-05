import { useMemo, useState } from "react"
import { useNotification } from "../../hooks/useNotification"
import { useAllProjectsMeta } from "../../hooks/useProjectMeta"
import { useWallet } from "../../hooks/useWallet"
import {
	getLastTxHash,
	releaseBatch,
	submitDelivery,
} from "../../lib/adenda-client"
import { parseAdendaError } from "../../lib/adenda-errors"
import { shortAddr } from "../../lib/adenda-format"
import { sha256Hex } from "../../lib/adenda-hash"
import { addRoomDisputeLog } from "../../lib/rooms-client"
import { filtrarEntregablesProveedor } from "../perspectiva/modelo"
import { useProyectos } from "../proyectos/useProyectos"

export function useSubcontratista() {
	const { address, signTransaction } = useWallet()
	const { consulta } = useProyectos()
	const { getMeta } = useAllProjectsMeta()
	const { addNotification } = useNotification()
	const [proveedorElegido, setProveedorElegido] = useState<string>("")
	const [accionEnCurso, setAccionEnCurso] = useState<string | null>(null)

	const proyectos = useMemo(
		() => consulta.data?.proyectos ?? [],
		[consulta.data?.proyectos],
	)

	const proveedoresDisponibles = useMemo(() => {
		const set = new Set<string>()
		for (const item of proyectos) {
			for (const nodo of item.tablero.nodes) {
				if (nodo.status !== "Cancelled") set.add(nodo.payee)
			}
		}
		return Array.from(set)
	}, [proyectos])

	const proveedorActivo =
		proveedorElegido ||
		(address && proveedoresDisponibles.includes(address)
			? address
			: (proveedoresDisponibles[0] ?? address ?? ""))

	const entregables = useMemo(
		() =>
			filtrarEntregablesProveedor(
				proyectos,
				proveedorActivo,
				(pid) => getMeta(pid)?.name || `Proyecto #${pid.toString()}`,
			),
		[proyectos, proveedorActivo, getMeta],
	)

	const esWalletPropia = Boolean(address && address === proveedorActivo)

	async function entregarNodo(
		proyectoId: bigint,
		nodoId: bigint,
		nota: string,
		evidenciaUri: string,
	) {
		if (!address) {
			addNotification("Conecta tu wallet para enviar la entrega.", "warning")
			return
		}
		const clave = `deliver-${proyectoId.toString()}-${nodoId.toString()}`
		setAccionEnCurso(clave)
		try {
			const evidenceHash = await sha256Hex({
				pid: Number(proyectoId),
				nid: Number(nodoId),
				actor: address,
				action: "deliver",
				note: nota.trim() || "Entrega enviada desde vista Subcontratista",
				evidenceUri: evidenciaUri.trim(),
			})
			await submitDelivery({
				projectId: proyectoId,
				nodeId: nodoId,
				payee: address,
				evidenceHash,
				signTransaction,
			})
			await addRoomDisputeLog(Number(proyectoId), Number(nodoId), {
				actor: address,
				action: "deliver",
				note: nota.trim() || "Entrega enviada desde vista Subcontratista",
				evidenceUri: evidenciaUri.trim(),
				txHash: getLastTxHash() ?? undefined,
			})
			addNotification(
				`Entrega #${nodoId.toString()} registrada on-chain. Inicia ventana de revisión de 7 días.`,
				"success",
			)
			await consulta.refetch()
		} catch (err) {
			addNotification(parseAdendaError(err).message, "error")
		} finally {
			setAccionEnCurso(null)
		}
	}

	async function cobrarNodo(proyectoId: bigint, nodoId: bigint) {
		if (!address) {
			addNotification("Conecta tu wallet para liberar el pago.", "warning")
			return
		}
		const clave = `release-${proyectoId.toString()}-${nodoId.toString()}`
		setAccionEnCurso(clave)
		try {
			await releaseBatch({
				projectId: proyectoId,
				nodeIds: [nodoId],
				sourceAddress: address,
				signTransaction,
			})
			addNotification(
				`Pago del entregable #${nodoId.toString()} liberado a ${shortAddr(proveedorActivo)}.`,
				"success",
			)
			await consulta.refetch()
		} catch (err) {
			addNotification(parseAdendaError(err).message, "error")
		} finally {
			setAccionEnCurso(null)
		}
	}

	return {
		consulta,
		address,
		proveedoresDisponibles,
		proveedorActivo,
		setProveedorElegido,
		entregables,
		esWalletPropia,
		accionEnCurso,
		entregarNodo,
		cobrarNodo,
	}
}
