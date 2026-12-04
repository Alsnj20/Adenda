import { type FormEvent, useState } from "react"
import { Link } from "react-router-dom"
import { formatDeadline, formatUsdc } from "../../lib/adenda-format"
import { botonPrimario, campo, panel } from "../../styles/controles"
import type { EntregableProveedorItem } from "../perspectiva/modelo"

export function TarjetaEntregableProveedor({
	item,
	esWalletPropia,
	ocupado,
	onEntregar,
}: {
	item: EntregableProveedorItem
	esWalletPropia: boolean
	ocupado: boolean
	onEntregar: (nota: string, evidenciaUri: string) => Promise<void>
}) {
	const [nota, setNota] = useState("")
	const [evidenciaUri, setEvidenciaUri] = useState("")
	const { nodo } = item
	const sinFondeo = nodo.status === "Draft"
	const puedeEntregar =
		nodo.status === "Funded" && !nodo.blocked && !item.esCancelado

	async function manejarEnvio(evento: FormEvent<HTMLFormElement>) {
		evento.preventDefault()
		await onEntregar(nota, evidenciaUri)
		setNota("")
		setEvidenciaUri("")
	}

	return (
		<article className={`${panel} grid gap-4 p-5`}>
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div>
					<span className="font-etiqueta text-xs text-texto-secundario">
						{item.proyectoNombre} · Entregable #{nodo.id.toString()}
					</span>
					<h2 className="m-0 font-marca text-lg font-bold">
						{formatUsdc(nodo.amount, { compact: true })} USDC
					</h2>
				</div>
				<span
					className={`rounded-control px-2.5 py-1 text-xs font-semibold ${
						sinFondeo || nodo.status === "Disputed"
							? "bg-riesgo-fondo text-riesgo-texto"
							: nodo.status === "Approved" || nodo.status === "Released"
								? "bg-exito-fondo text-exito-texto"
								: "bg-revision-fondo text-revision-texto"
					}`}
				>
					{sinFondeo ? "Falta depósito" : nodo.status}
				</span>
			</div>

			<div className="flex flex-wrap gap-3 text-xs text-texto-secundario">
				<span>
					Asegurado: {formatUsdc(nodo.funded_amount, { compact: true })}
				</span>
				<span>· Vence: {formatDeadline(nodo.deadline)}</span>
				{nodo.blocked && <span>· Esperando dependencias previas</span>}
			</div>

			{sinFondeo && (
				<p
					role="status"
					className="m-0 rounded-control bg-riesgo-fondo p-3 text-xs font-medium text-riesgo-texto"
				>
					Espera: este entregable aún no tiene depósito asegurado en bóveda.
					Pedir revisión se activa cuando el fondeo quede acreditado.
				</p>
			)}

			{puedeEntregar && (
				<form onSubmit={(e) => void manejarEnvio(e)} className="grid gap-2.5">
					<input
						className={campo}
						placeholder="Enlace de evidencia (IPFS, Drive, PR, fotos…)"
						value={evidenciaUri}
						onChange={(e) => setEvidenciaUri(e.target.value)}
					/>
					<input
						className={campo}
						placeholder="Nota de entrega para revisión"
						value={nota}
						onChange={(e) => setNota(e.target.value)}
					/>
					<div className="flex flex-wrap items-center justify-between gap-2">
						{!esWalletPropia && (
							<span className="text-xs text-texto-secundario">
								Para firmar on-chain, selecciona la wallet de este proveedor.
							</span>
						)}
						<button
							type="submit"
							className={`${botonPrimario} ml-auto cursor-pointer disabled:opacity-55`}
							disabled={ocupado || !esWalletPropia}
						>
							{ocupado
								? "Enviando entrega…"
								: "Subir evidencia y pedir revisión"}
						</button>
					</div>
				</form>
			)}

			<div className="flex justify-end border-0 border-t border-solid border-borde pt-2">
				<Link
					to={`/p/${item.proyectoId.toString()}`}
					className="text-xs font-semibold text-texto no-underline hover:underline"
				>
					Ver proyecto completo →
				</Link>
			</div>
		</article>
	)
}
