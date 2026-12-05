import { shortAddr } from "../../../lib/adenda-format"
import { txExplorerUrl } from "../../../lib/testnet-signer"
import { panel } from "../../../styles/controles"
import { type Room } from "../room-api"
import { useRoomTxLog } from "./txLogSala"

interface TarjetaActor {
	clave: string
	titulo: string
	borde: string
	correos: string[]
	wallets: string[]
	pendiente: string
	tienePendiente: boolean
}

function resumirActores(room: Room): TarjetaActor[] {
	const miembrosDe = (role: Room["role"]) =>
		room.members.filter((m) => m.role === role)

	const empresaMembers = miembrosDe("business")
	const clienteMembers = miembrosDe("client")
	const proveedorMembers = miembrosDe("provider")
	const arbitroMembers = miembrosDe("arbiter")

	const aprobados = room.deliverables.filter(
		(d) => d.status.toLowerCase() === "approved",
	)
	const entregados = room.deliverables.filter(
		(d) => d.status.toLowerCase() === "delivered",
	)
	const disputados = room.deliverables.filter(
		(d) => d.status.toLowerCase() === "disputed",
	)
	const fondeados = room.deliverables.filter(
		(d) => d.status.toLowerCase() === "funded",
	)
	const sinFondear = room.deliverables.filter(
		(d) =>
			d.status.toLowerCase() === "draft" &&
			BigInt(d.fundedAmount ?? "0") < BigInt(d.amount ?? "0"),
	)

	let pendienteEmpresa = "Al día"
	let alertaEmpresa = false
	if (room.status === "draft") {
		if (!room.scope) {
			pendienteEmpresa = "Definir alcance y entregables"
			alertaEmpresa = true
		} else if (room.scope.accepted) {
			pendienteEmpresa = "Activar proyecto en Stellar"
			alertaEmpresa = true
		} else {
			pendienteEmpresa = "Esperando aprobación del cliente"
		}
	} else if (aprobados.length > 0) {
		pendienteEmpresa = `Pagar lote (${aprobados.length} ${aprobados.length === 1 ? "aprobado" : "aprobados"})`
		alertaEmpresa = true
	}

	let pendienteCliente = "Al día"
	let alertaCliente = false
	if (clienteMembers.length === 0) {
		pendienteCliente = "Pendiente de unirse a la sala"
		alertaCliente = true
	} else if (room.status === "draft") {
		if (room.scope && !room.scope.accepted) {
			pendienteCliente = "Aprobar alcance borrador"
			alertaCliente = true
		} else if (!room.scope) {
			pendienteCliente = "Esperando propuesta de alcance"
		} else {
			pendienteCliente = "Alcance aprobado · esperando activación"
		}
	} else if (entregados.length > 0) {
		pendienteCliente = `Revisar entrega #${entregados.map((d) => d.id).join(", #")}`
		alertaCliente = true
	} else if (room.pendingAmendment) {
		pendienteCliente = `Firmar / fondear adenda #${room.pendingAmendment.id}`
		alertaCliente = true
	} else if (sinFondear.length > 0) {
		pendienteCliente = `Fondear ${sinFondear.length} ${sinFondear.length === 1 ? "entregable" : "entregables"}`
		alertaCliente = true
	}

	let pendienteProveedores = "Al día"
	let alertaProveedores = false
	if (room.status === "draft") {
		pendienteProveedores =
			proveedorMembers.length === 0
				? "Pendientes de unirse"
				: "Esperando activación y fondeo"
	} else if (fondeados.length > 0) {
		pendienteProveedores = `Entregar #${fondeados.map((d) => d.id).join(", #")}`
		alertaProveedores = true
	} else if (sinFondear.length > 0) {
		pendienteProveedores = "Esperando fondeo del cliente"
	}

	let pendienteArbitro = "Sin disputas"
	let alertaArbitro = false
	if (disputados.length > 0) {
		pendienteArbitro = `Resolver disputa #${disputados.map((d) => d.id).join(", #")}`
		alertaArbitro = true
	} else if (arbitroMembers.length === 0) {
		pendienteArbitro = "Opcional · sin asignar"
	}

	return [
		{
			clave: "business",
			titulo: "Empresa / Bell",
			borde: "border-s-accion",
			correos: empresaMembers.map((m) => m.email),
			wallets: empresaMembers.flatMap((m) => m.wallets),
			pendiente: pendienteEmpresa,
			tienePendiente: alertaEmpresa,
		},
		{
			clave: "client",
			titulo: "Cliente",
			borde: "border-s-rosa",
			correos: clienteMembers.map((m) => m.email),
			wallets: clienteMembers.flatMap((m) => m.wallets),
			pendiente: pendienteCliente,
			tienePendiente: alertaCliente,
		},
		{
			clave: "provider",
			titulo: "Proveedores",
			borde: "border-s-aqua",
			correos: proveedorMembers.map((m) => m.email),
			wallets: proveedorMembers.flatMap((m) => m.wallets),
			pendiente: pendienteProveedores,
			tienePendiente: alertaProveedores,
		},
		{
			clave: "arbiter",
			titulo: "Árbitro",
			borde: "border-s-uva",
			correos: arbitroMembers.map((m) => m.email),
			wallets: arbitroMembers.flatMap((m) => m.wallets),
			pendiente: pendienteArbitro,
			tienePendiente: alertaArbitro,
		},
	]
}

export function ResumenActoresYLogSala({
	room,
	activeAddress,
}: {
	room: Room
	activeAddress?: string
}) {
	const actores = resumirActores(room)
	const txLog = useRoomTxLog(room.projectId)

	return (
		<section
			aria-label="Estado de actores y transacciones"
			className="grid gap-4"
		>
			<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
				{actores.map((actor) => {
					const walletActivaAqui = Boolean(
						activeAddress && actor.wallets.includes(activeAddress),
					)
					return (
						<article
							key={actor.clave}
							className={`${panel} grid content-between gap-2.5 border-0 border-s-[3px] border-solid p-4 ${actor.borde}`}
						>
							<div className="grid gap-1">
								<div className="flex items-center justify-between gap-2">
									<span className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
										{actor.titulo}
									</span>
									{walletActivaAqui && (
										<span className="rounded-control bg-navegacion px-1.5 py-0.5 font-etiqueta text-[9px] text-accion uppercase">
											Tú
										</span>
									)}
								</div>
								<p className="m-0 truncate text-xs font-medium text-texto">
									{actor.correos.length > 0
										? actor.correos.join(", ")
										: "Sin asignar"}
								</p>
								<span className="font-etiqueta text-[11px] text-texto-secundario">
									{actor.wallets.length > 0
										? `Wallet: ${actor.wallets.map(shortAddr).join(", ")}`
										: "Sin wallet vinculada"}
								</span>
							</div>
							<span
								className={`inline-flex w-fit items-center gap-1.5 rounded-control px-2 py-0.5 text-[11px] ${
									actor.tienePendiente
										? "bg-revision-fondo text-revision-texto"
										: "bg-fondo-niebla text-texto-secundario"
								}`}
							>
								<span
									aria-hidden="true"
									className={`size-1.5 rounded-full ${actor.tienePendiente ? "bg-current" : "bg-borde"}`}
								/>
								{actor.pendiente}
							</span>
						</article>
					)
				})}
			</div>

			{txLog.length > 0 && (
				<div className={`${panel} grid gap-2.5 p-4`}>
					<div className="flex items-center justify-between gap-2">
						<span className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
							Transacciones firmadas en esta sesión ({txLog.length})
						</span>
						<span className="font-etiqueta text-[10px] text-verde-ir">
							Stellar Testnet
						</span>
					</div>
					<ul className="m-0 grid list-none divide-y divide-borde/50 p-0 text-xs">
						{txLog.slice(0, 6).map((entry) => (
							<li
								key={entry.id}
								className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
							>
								<div className="flex items-center gap-2">
									<span
										aria-hidden="true"
										className="size-1.5 shrink-0 rounded-full bg-accion"
									/>
									<span className="font-medium text-texto">{entry.label}</span>
									<span className="font-etiqueta text-[11px] text-texto-secundario">
										{new Date(entry.timestamp).toLocaleTimeString("es-PE", {
											hour: "2-digit",
											minute: "2-digit",
											second: "2-digit",
										})}
									</span>
								</div>
								<a
									href={txExplorerUrl(entry.hash)}
									target="_blank"
									rel="noreferrer"
									className="font-etiqueta text-[11px] text-verde-ir underline underline-offset-4 hover:text-texto"
								>
									{entry.hash.slice(0, 8)}…{entry.hash.slice(-6)} ↗
								</a>
							</li>
						))}
					</ul>
				</div>
			)}
		</section>
	)
}
