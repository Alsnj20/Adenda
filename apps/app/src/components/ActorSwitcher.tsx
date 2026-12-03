import { type FC, useState } from "react"
import { useNotification } from "../hooks/useNotification"
import { useWallet } from "../hooks/useWallet"
import { shortAddr } from "../lib/adenda-format"

interface DemoActor {
	key: string
	label: string
	role: string
	address: string
}

function loadDemoActors(): DemoActor[] {
	const env = (import.meta.env ?? {}) as Record<string, string | undefined>
	return [
		{
			key: "pm",
			label: "PM (AndesTech)",
			role: "Admin",
			address: env.PUBLIC_DEMO_PM || "",
		},
		{
			key: "cliente",
			label: "Minera del Sur",
			role: "Funder",
			address: env.PUBLIC_DEMO_CLIENTE || "",
		},
		{
			key: "datos",
			label: "Datos",
			role: "Proveedor #1",
			address: env.PUBLIC_DEMO_DATOS || "",
		},
		{
			key: "diseno",
			label: "Diseño UI",
			role: "Proveedor #2",
			address: env.PUBLIC_DEMO_DISENO || "",
		},
		{
			key: "auditoria",
			label: "Auditoría",
			role: "Proveedor #3",
			address: env.PUBLIC_DEMO_AUDITORIA || "",
		},
		{
			key: "redaccion",
			label: "Redacción",
			role: "Proveedor #4",
			address: env.PUBLIC_DEMO_REDACCION || "",
		},
	]
}

export const ActorSwitcher: FC = () => {
	const [expanded, setExpanded] = useState(false)
	const { address } = useWallet()
	const { addNotification } = useNotification()

	if (!import.meta.env.DEV) {
		return null
	}

	const actors = loadDemoActors()
	const activeActor = actors.find((a) => a.address && a.address === address)

	const handleCopy = async (actor: DemoActor) => {
		if (!actor.address) {
			addNotification(
				`Configura la variable PUBLIC_DEMO_${actor.key.toUpperCase()} en .env`,
				"warning",
			)
			return
		}
		try {
			await navigator.clipboard.writeText(actor.address)
			addNotification(
				`Dirección de ${actor.label} copiada (${shortAddr(actor.address)})`,
				"success",
			)
		} catch {
			addNotification("No se pudo copiar al portapapeles.", "error")
		}
	}

	return (
		<div className="mb-3 rounded-panel bg-navegacion px-4 py-3 text-xs text-texto-inverso">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex flex-wrap items-center gap-2.5">
					<span className="rounded-control bg-panel px-2 py-0.5 font-etiqueta text-[11px] font-bold tracking-[0.04em] text-accion">
						DEV · ACTORES DEMO
					</span>
					<span className="text-texto-inverso-suave">
						{activeActor
							? `Activo en Freighter: ${activeActor.label} (${activeActor.role})`
							: address
								? `Wallet conectada: ${shortAddr(address)}`
								: "Sin wallet conectada"}
					</span>
				</div>
				<button
					type="button"
					aria-expanded={expanded}
					onClick={() => setExpanded((prev) => !prev)}
					className="min-h-9 cursor-pointer rounded-control border border-solid border-texto-inverso/20 bg-panel px-3 py-1.5 text-xs font-semibold text-texto-inverso hover:border-accion/60 hover:bg-panel/80"
				>
					{expanded ? "Ocultar actores ▲" : "Mostrar 6 actores ▼"}
				</button>
			</div>

			{expanded && (
				<>
					<div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2">
						{actors.map((actor) => {
							const isActive = Boolean(
								actor.address && address === actor.address,
							)
							return (
								<button
									key={actor.key}
									type="button"
									onClick={() => void handleCopy(actor)}
									className={`flex cursor-pointer items-center justify-between gap-2 rounded-control border border-solid px-3 py-2 text-left transition-colors ${
										isActive
											? "border-accion bg-panel text-texto-inverso"
											: "border-texto-inverso/15 bg-panel/70 text-texto-inverso hover:border-texto-inverso/30 hover:bg-panel"
									}`}
									title={
										actor.address
											? `Clic para copiar ${actor.address}`
											: "Variable no configurada"
									}
								>
									<div className="min-w-0">
										<div className="text-[13px] font-semibold">
											{actor.label}
										</div>
										<div className="text-[11px] text-texto-inverso-suave">
											{actor.role} ·{" "}
											{actor.address ? shortAddr(actor.address) : "Sin .env"}
										</div>
									</div>
									<span
										className={`shrink-0 font-etiqueta text-[11px] font-semibold ${
											isActive ? "text-accion" : "text-texto-inverso-suave"
										}`}
									>
										{isActive ? "Activo" : "Copiar"}
									</span>
								</button>
							)
						})}
					</div>
					<p className="m-0 mt-2.5 text-[11px] text-texto-inverso-suave">
						Solo referencia y copia rápida: cambia la cuenta directamente en
						Freighter para firmar con cada actor.
					</p>
				</>
			)}
		</div>
	)
}

export default ActorSwitcher
