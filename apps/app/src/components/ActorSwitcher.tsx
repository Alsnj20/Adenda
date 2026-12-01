import React, { useState } from "react"
import { useNotification } from "../hooks/useNotification"
import { useWallet } from "../hooks/useWallet"
import { shortAddr } from "../lib/adenda-format"
import styles from "./adenda.module.css"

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

export const ActorSwitcher: React.FC = () => {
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
		<div className={styles.actorBar}>
			<div className={styles.actorBarHeader}>
				<div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
					<span
						style={{
							fontWeight: 700,
							letterSpacing: "0.04em",
							fontSize: "0.72rem",
							background: "rgba(99, 102, 241, 0.3)",
							padding: "0.15rem 0.45rem",
							borderRadius: "4px",
							color: "#c7d2fe",
						}}
					>
						DEV · ACTORES DEMO
					</span>
					<span style={{ color: "#94a3b8" }}>
						{activeActor
							? `Activo en Freighter: ${activeActor.label} (${activeActor.role})`
							: address
								? `Wallet conectada: ${shortAddr(address)}`
								: "Sin wallet conectada"}
					</span>
				</div>
				<button
					type="button"
					onClick={() => setExpanded((prev) => !prev)}
					style={{
						background: "rgba(255,255,255,0.08)",
						border: "1px solid rgba(255,255,255,0.18)",
						color: "#f8fafc",
						fontSize: "0.76rem",
						padding: "0.25rem 0.6rem",
					}}
				>
					{expanded ? "Ocultar actores ▲" : "Mostrar 6 actores ▼"}
				</button>
			</div>

			{expanded && (
				<>
					<div className={styles.actorGrid}>
						{actors.map((actor) => {
							const isActive = Boolean(actor.address && address === actor.address)
							return (
								<button
									key={actor.key}
									type="button"
									onClick={() => void handleCopy(actor)}
									className={`${styles.actorChip} ${isActive ? styles.actorChipActive : ""}`}
									title={
										actor.address
											? `Clic para copiar ${actor.address}`
											: "Variable no configurada"
									}
								>
									<div>
										<div style={{ fontWeight: 600, fontSize: "0.8rem" }}>
											{actor.label}
										</div>
										<div style={{ fontSize: "0.72rem", color: "#94a3b8" }}>
											{actor.role} ·{" "}
											{actor.address ? shortAddr(actor.address) : "Sin .env"}
										</div>
									</div>
									<span style={{ fontSize: "0.72rem", opacity: 0.85 }}>
										{isActive ? "Activo" : "Copiar"}
									</span>
								</button>
							)
						})}
					</div>
					<div
						style={{
							marginTop: "0.55rem",
							fontSize: "0.74rem",
							color: "#94a3b8",
						}}
					>
						Solo referencia y copia rápida: cambia la cuenta directamente en
						Freighter para firmar con cada actor.
					</div>
				</>
			)}
		</div>
	)
}

export default ActorSwitcher
