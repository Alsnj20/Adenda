import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Link, useParams } from "react-router-dom"
import { useProyectos } from "../features/proyectos/useProyectos"
import { useNotification } from "../hooks/useNotification"
import { useAllProjectsMeta } from "../hooks/useProjectMeta"
import { fetchProjectDeposits } from "../lib/adenda-api"
import { deriveMuxedContractAddress } from "../lib/adenda-bell"
import { getAdendaConfig } from "../lib/adenda-client"
import { formatUsdc, shortAddr } from "../lib/adenda-format"
import { botonPrimario, botonSecundario, panel } from "../styles/controles"

export default function DepositosClientePage() {
	const { pid: pidParam } = useParams<{ pid?: string }>()
	const { consulta } = useProyectos()
	const { getMeta } = useAllProjectsMeta()
	const { addNotification } = useNotification()

	const proyectos = consulta.data?.proyectos ?? []
	const [pidFiltro, setPidFiltro] = useState(pidParam || "")

	const activo =
		proyectos.find((p) => p.id.toString() === pidFiltro) ?? proyectos[0]

	const depositosQuery = useQuery({
		queryKey: ["adenda", "client-deposits", activo?.id.toString() ?? "none"],
		enabled: Boolean(activo),
		queryFn: () => fetchProjectDeposits(Number(activo!.id)),
	})

	const depositos = depositosQuery.data ?? []
	const config = getAdendaConfig()
	const bellGenesis =
		activo && config.adendaContractId
			? deriveMuxedContractAddress(config.adendaContractId, activo.id, 0n)
			: ""

	const pendiente =
		activo?.adenda && !activo.adenda.executed
			? activo.adenda.required_funding - activo.adenda.funded_so_far
			: 0n
	const pendientePositivo = pendiente > 0n ? pendiente : 0n
	const reembolsado = activo?.proyecto.cancelled ? activo.tablero.funded : 0n

	async function copiarBell() {
		if (!bellGenesis) return
		try {
			await navigator.clipboard.writeText(bellGenesis)
			addNotification("Dirección Bell W… copiada.", "success")
		} catch {
			addNotification("No se pudo copiar la dirección.", "error")
		}
	}

	return (
		<div className="grid gap-6 text-texto">
			<header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
				<div>
					<span className="font-etiqueta text-xs font-semibold tracking-wider text-texto-secundario uppercase">
						Cliente · Bóveda y depósitos
					</span>
					<h1 className="m-0 font-marca text-[clamp(1.85rem,3.5vw,2.5rem)] leading-tight font-medium">
						Mis depósitos
					</h1>
					<p className="m-0 mt-1 text-sm text-texto-secundario">
						Cada depósito hacia la cuenta multiplexada <code>W…</code> queda
						aislado y asignado al proyecto.
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{proyectos.length > 1 && (
						<select
							aria-label="Filtrar depósitos por proyecto"
							className="min-h-11 rounded-control border border-borde bg-superficie px-3 py-2 text-sm text-texto"
							value={activo?.id.toString() ?? ""}
							onChange={(e) => setPidFiltro(e.target.value)}
						>
							{proyectos.map((item) => (
								<option key={item.id.toString()} value={item.id.toString()}>
									{getMeta(item.id)?.name || `Proyecto #${item.id.toString()}`}
								</option>
							))}
						</select>
					)}
					{activo && (
						<Link
							to={`/cliente/p/${activo.id.toString()}`}
							className={botonSecundario}
						>
							Volver al proyecto
						</Link>
					)}
				</div>
			</header>

			<section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						Depositado
					</span>
					<strong className="font-marca text-2xl font-medium">
						{activo
							? formatUsdc(activo.tablero.funded, { compact: true })
							: "$0"}
					</strong>
					<span className="text-xs text-texto-secundario">
						{depositos.length} movimientos indexados en API
					</span>
				</div>
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						Pendiente
					</span>
					<strong className="font-marca text-2xl font-medium">
						{formatUsdc(pendientePositivo, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						{activo?.adenda
							? `Cambio #${activo.adenda.id.toString()} por depositar`
							: "Al día"}
					</span>
				</div>
				<div className={`${panel} grid gap-1`}>
					<span className="font-etiqueta text-[11px] text-texto-secundario uppercase">
						Reembolsado
					</span>
					<strong className="font-marca text-2xl font-medium">
						{formatUsdc(reembolsado, { compact: true })}
					</strong>
					<span className="text-xs text-texto-secundario">
						{activo?.proyecto.cancelled
							? "Proyecto cancelado"
							: "Sin reembolsos"}
					</span>
				</div>
			</section>

			{bellGenesis && activo && (
				<section className="flex flex-wrap items-center justify-between gap-4 rounded-panel bg-navegacion p-5 text-texto-inverso">
					<div className="grid min-w-0 gap-1">
						<span className="font-etiqueta text-[11px] font-bold tracking-wider text-accion uppercase">
							Dirección de fondeo Bell · Proyecto #{activo.id.toString()}
						</span>
						<code className="rounded-control bg-panel px-2.5 py-1.5 font-etiqueta text-xs break-all text-texto-inverso">
							{bellGenesis}
						</code>
					</div>
					<div className="flex flex-wrap gap-2">
						<button
							type="button"
							className={`${botonPrimario} cursor-pointer`}
							onClick={() => void copiarBell()}
						>
							Copiar W…
						</button>
						<Link
							to={`/p/${activo.id.toString()}`}
							className="inline-flex min-h-11 items-center rounded-control border border-solid border-texto-inverso/25 bg-panel px-3 py-2 text-sm font-semibold text-texto-inverso no-underline hover:border-accion/60"
						>
							Fondear en tablero →
						</Link>
					</div>
				</section>
			)}

			<section className={`${panel} grid gap-3`}>
				<h2 className="m-0 font-marca text-lg font-bold">
					Movimientos de depósito
				</h2>
				{depositos.length === 0 ? (
					<p className="m-0 text-sm text-texto-secundario">
						No se encontraron depósitos Bell registrados en PostgreSQL para este
						proyecto todavía.
					</p>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full border-collapse text-left text-sm">
							<thead>
								<tr className="border-0 border-b border-solid border-borde text-xs text-texto-secundario">
									<th className="py-2 pr-3">Concepto</th>
									<th className="py-2 pr-3">Tx / Código</th>
									<th className="py-2 pr-3">Remitente</th>
									<th className="py-2 pr-3">Estado</th>
									<th className="py-2 text-right">Monto</th>
								</tr>
							</thead>
							<tbody>
								{depositos.map((dep, idx) => (
									<tr
										key={dep.txHash || `cdep-${idx}`}
										className="border-0 border-b border-solid border-borde/60"
									>
										<td className="py-2.5 pr-3 font-semibold">
											{dep.aid ? `Cambio #${dep.aid}` : "Fondeo génesis"}
										</td>
										<td className="py-2.5 pr-3 font-etiqueta text-xs">
											{shortAddr(dep.txHash)}
										</td>
										<td className="py-2.5 pr-3 font-etiqueta text-xs">
											{shortAddr(dep.sender)}
										</td>
										<td className="py-2.5 pr-3 text-xs">{dep.status}</td>
										<td className="py-2.5 text-right font-etiqueta font-semibold text-exito-texto">
											{formatUsdc(BigInt(dep.amountStroops || "0"))}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</section>
		</div>
	)
}
