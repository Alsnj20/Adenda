import { useQuery } from "@tanstack/react-query"
import React, { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import styles from "../components/adenda.module.css"
import {
	type Amendment,
	type Project,
	type ProjectDashboard,
	getAdendaConfig,
	getAmendment,
	getDashboard,
	getProject,
	getProjectCount,
} from "../lib/adenda-client"
import { formatUsdc, shortAddr } from "../lib/adenda-format"
import { useAllProjectsMeta } from "../hooks/useProjectMeta"
import { findActorByPublicKey } from "../lib/testnet-signer"

interface ProjectCardData {
	pid: bigint
	project: Project
	dashboard: ProjectDashboard
	amendments: Amendment[]
}

function isProjectCancelled(data: ProjectCardData): boolean {
	const { project, dashboard } = data
	return Boolean(
		project.cancelled ||
			(dashboard.nodes.length > 0 &&
				dashboard.nodes.every((n) => n.status === "Cancelled")),
	)
}

function getLifecyclePill(data: ProjectCardData): {
	label: string
	cls: string | undefined
} {
	const { dashboard, amendments } = data
	const nodes = dashboard.nodes
	const hasPendingAmendment = amendments.some((a) => !a.executed)

	if (isProjectCancelled(data)) {
		return { label: "⚪ Cancelado y reembolsado", cls: styles.badgeGray }
	}
	const nonCancelled = nodes.filter((n) => n.status !== "Cancelled")
	if (
		nonCancelled.length > 0 &&
		nonCancelled.every((n) => n.status === "Released")
	) {
		return { label: "✅ Pagado 100%", cls: styles.badgeGreen }
	}
	if (hasPendingAmendment) {
		return { label: "⏳ Adenda Pendiente", cls: styles.badgeYellow }
	}
	if (dashboard.at_risk > 0) {
		return { label: "⚠️ Sin respaldo completo", cls: styles.badgeRed }
	}
	return { label: "🟢 En Curso", cls: styles.badgeTeal }
}

function getCardTryHint(data: ProjectCardData): string {
	const { dashboard, amendments, project } = data
	if (isProjectCancelled(data)) {
		return "👉 Cancelado: entra para ver la liquidación final y reembolso al Cliente"
	}

	const firstPending = amendments.find((a) => !a.executed)
	if (firstPending) {
		const signed = new Set(firstPending.signatures)
		const missingAddr = firstPending.required_signers.find(
			(addr) => !signed.has(addr),
		)
		const nextVersion = (dashboard.version + 1n).toString()
		if (missingAddr) {
			const actor = findActorByPublicKey(missingAddr)
			const who = actor?.label ?? (missingAddr === project.funder ? "el Cliente" : "el firmante pendiente")
			return `👉 Entra a la Adenda #${firstPending.id.toString()} para firmar como ${who} y activar la v${nextVersion}`
		}
		if (firstPending.funded_so_far < firstPending.required_funding) {
			return `👉 Entra a la Adenda #${firstPending.id.toString()} para confirmar el depósito Bell y activar la v${nextVersion}`
		}
		return `👉 Entra a la Adenda #${firstPending.id.toString()} para completar su activación`
	}

	const nonCancelled = dashboard.nodes.filter((n) => n.status !== "Cancelled")
	if (
		nonCancelled.length > 0 &&
		nonCancelled.every((n) => n.status === "Released")
	) {
		return "👉 Proyecto completado: revisa el historial de versiones y pagos ya cobrados"
	}

	if (dashboard.nodes.some((n) => n.status === "Approved")) {
		return "👉 Hay entregables con visto bueno listos para cobrar directo"
	}

	if (dashboard.nodes.some((n) => n.status === "Funded" && !n.blocked)) {
		const clientActor = findActorByPublicKey(project.funder)
		const who = clientActor?.label ?? "Cliente"
		return `👉 Entra al tablero para dar visto bueno como ${who} y cobrar entregables`
	}

	if (dashboard.nodes.some((n) => n.status === "Draft")) {
		return "👉 Envía USDC a la bóveda Bell W… y confirma el depósito para comenzar"
	}

	return "👉 Abre el tablero para revisar entregas, depósitos y adendas"
}

const Home: React.FC = () => {
	const navigate = useNavigate()
	const [projectIdInput, setProjectIdInput] = useState("")
	const [inputError, setInputError] = useState<string | null>(null)
	const cfg = getAdendaConfig()
	const { getMeta: getProjectMetaFromApi } = useAllProjectsMeta()

	const projectsQuery = useQuery<ProjectCardData[]>({
		queryKey: ["adenda", "all-projects", cfg.adendaContractId],
		enabled: Boolean(cfg.adendaContractId),
		refetchInterval: 15_000,
		queryFn: async () => {
			const countBig = await getProjectCount()
			const count = Number(countBig)
			if (count <= 0) return []

			const ids = Array.from({ length: count }, (_, idx) => BigInt(idx + 1))
			const settled = await Promise.allSettled(
				ids.map(async (pid): Promise<ProjectCardData> => {
					const [dashboard, project] = await Promise.all([
						getDashboard(pid),
						getProject(pid),
					])
					const amCount = Number(project.amendment_count)
					const amendments =
						amCount > 0
							? await Promise.all(
									Array.from({ length: amCount }, (_, idx) =>
										getAmendment(pid, BigInt(idx + 1)),
									),
								)
							: []
					return { pid, project, dashboard, amendments }
				}),
			)

			return settled
				.filter(
					(r): r is PromiseFulfilledResult<ProjectCardData> =>
						r.status === "fulfilled",
				)
				.map((r) => r.value)
		},
	})

	const handleOpenProject = (e: React.FormEvent) => {
		e.preventDefault()
		const cleaned = projectIdInput.trim()
		if (!/^\d+$/.test(cleaned) || Number(cleaned) <= 0) {
			setInputError("Ingresa un ID numérico de proyecto válido (mayor a 0).")
			return
		}
		setInputError(null)
		navigate(`/p/${cleaned}`)
	}

	const onChainProjects = projectsQuery.data ?? []

	return (
		<div className={styles.pageStack}>
			{/* Hero */}
			<section className={styles.hero}>
				<span className={styles.heroEyebrow}>
					Stellar Testnet · Bóveda Bell (W…) · Cambio de usuario en 1 clic
				</span>
				<h1 className={styles.heroTitle}>
					Acuerdos de proyecto con pagos protegidos y cambios sin fricción.
				</h1>
				<p className={styles.heroLead}>
					Organiza entregas con dependencias claras, resguarda el presupuesto en
					una bóveda compartida en USDC y acuerda cambios solo con los
					participantes afectados.
				</p>

				<div className={styles.heroActions}>
					<Link
						to="/setup"
						className={`${styles.btn} ${styles.btnPrimary}`}
						style={{ padding: "0.65rem 1.25rem", fontSize: "0.95rem" }}
					>
						+ Nuevo proyecto
					</Link>

					<form
						onSubmit={handleOpenProject}
						className={styles.openProjectForm}
						aria-label="Abrir proyecto por ID"
					>
						<input
							type="number"
							min="1"
							step="1"
							placeholder="Ir a proyecto # (ej. 2)"
							value={projectIdInput}
							onChange={(e) => {
								setProjectIdInput(e.target.value)
								setInputError(null)
							}}
							style={{
								background: "rgba(255,255,255,0.96)",
								borderColor: "transparent",
							}}
						/>
						<button
							type="submit"
							className={styles.btn}
							style={{
								background: "rgba(255,255,255,0.14)",
								borderColor: "rgba(255,255,255,0.28)",
								color: "#ffffff",
							}}
						>
							Abrir
						</button>
					</form>
				</div>

				{inputError && (
					<div style={{ color: "#fecaca", fontSize: "0.85rem" }}>
						{inputError}
					</div>
				)}

				{/* 4-Step Visual Flow Strip */}
				<div className={styles.flowStrip} aria-label="Cómo funciona Adenda">
					<div className={styles.flowStep}>
						<div className={styles.flowStepTitle}>
							<span className={styles.flowStepNum}>1</span>
							Crear entregas
						</div>
						<div className={styles.flowStepDesc}>
							Define entregables, montos y dependencias
						</div>
					</div>
					<div className={styles.flowStep}>
						<div className={styles.flowStepTitle}>
							<span className={styles.flowStepNum}>2</span>
							Depositar a Bell (<code>W…</code>)
						</div>
						<div className={styles.flowStepDesc}>
							Bóveda compartida en USDC sin intermediarios
						</div>
					</div>
					<div className={styles.flowStep}>
						<div className={styles.flowStepTitle}>
							<span className={styles.flowStepNum}>3</span>
							Acordar cambios
						</div>
						<div className={styles.flowStepDesc}>
							Solo firman quienes se ven afectados
						</div>
					</div>
					<div className={styles.flowStep}>
						<div className={styles.flowStepTitle}>
							<span className={styles.flowStepNum}>4</span>
							Aprobar y cobrar
						</div>
						<div className={styles.flowStepDesc}>
							Cliente aprueba → Proveedor cobra directo
						</div>
					</div>
				</div>
			</section>

			{/* Projects Grid */}
			<section className={styles.sectionCard}>
				<div className={styles.sectionHeader}>
					<div>
						<h2 className={styles.sectionTitle}>
							Proyectos en Stellar Testnet ({onChainProjects.length})
						</h2>
						<p className={styles.sectionSubtitle}>
							Proyectos reales en Stellar Testnet (sin conectar wallet: cambia
							de usuario arriba a la derecha)
						</p>
					</div>
					<div className={styles.actionRow}>
						<button
							type="button"
							className={`${styles.btn} ${styles.btnSm}`}
							onClick={() => void projectsQuery.refetch()}
							disabled={projectsQuery.isFetching}
						>
							{projectsQuery.isFetching ? "Actualizando…" : "Actualizar"}
						</button>
						<Link
							to="/setup"
							className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
						>
							+ Nuevo proyecto
						</Link>
					</div>
				</div>

				{projectsQuery.isLoading && onChainProjects.length === 0 ? (
					<div className={styles.emptyState}>
						Cargando proyectos desde Stellar Testnet…
					</div>
				) : projectsQuery.isError ? (
					<div className={`${styles.alertBox} ${styles.alertError}`} role="alert">
						No se pudieron cargar los proyectos. Revisa tu conexión e intenta
						nuevamente.
					</div>
				) : onChainProjects.length === 0 ? (
					<div className={styles.emptyState}>
						Aún no hay proyectos registrados. Crea el primero con{" "}
						<strong>+ Nuevo proyecto</strong>.
					</div>
				) : (
					<div className={styles.amendmentGrid}>
						{onChainProjects.map((item) => {
							const meta = getProjectMetaFromApi(item.pid)
							const cancelled = isProjectCancelled(item)
							const statusPill = getLifecyclePill(item)
							const tryHint = getCardTryHint(item)
							const coveragePct = Math.min(
								100,
								Math.round(item.dashboard.coverage_bps / 100),
							)
							const pendingAmendments = item.amendments.filter(
								(a) => !a.executed,
							)
							const firstPending = cancelled ? undefined : pendingAmendments[0]

							return (
								<div
									key={item.pid.toString()}
									className={styles.amendmentCard}
									style={{
										cursor: "default",
										display: "flex",
										flexDirection: "column",
										gap: "0.7rem",
									}}
								>
									{/* Top badges */}
									<div className={styles.amendmentMetaRow}>
										<div style={{ display: "flex", gap: "0.4rem", alignItems: "center", flexWrap: "wrap" }}>
											<span className={`${styles.badge} ${styles.badgeIndigo}`}>
												#{item.pid.toString()} · v
												{item.dashboard.version.toString()}
											</span>
											<span className={`${styles.badge} ${statusPill.cls}`}>
												{statusPill.label}
											</span>
										</div>
										<span style={{ fontSize: "0.76rem", color: "var(--adenda-text-muted)" }}>
											{item.dashboard.nodes.length} entregables
										</span>
									</div>

									{/* Title & Client */}
									<div>
										<div style={{ fontWeight: 700, fontSize: "1.02rem", color: "var(--adenda-text)" }}>
											{meta?.name || `Proyecto #${item.pid.toString()}`}
										</div>
										<div style={{ fontSize: "0.82rem", color: "var(--adenda-text-secondary)" }}>
											Cliente: {meta?.client || shortAddr(item.project.funder)}
										</div>
									</div>

									{/* Budget & Coverage bar */}
									<div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
										<div
											style={{
												display: "flex",
												justifyContent: "space-between",
												fontSize: "0.82rem",
											}}
										>
											<span>
												Presupuesto:{" "}
												<strong>
													{formatUsdc(item.dashboard.budget, { compact: true })}
												</strong>
											</span>
											<span>
												{cancelled ? (
													<span style={{ color: "var(--adenda-text-muted)", fontWeight: 600 }}>
														Cancelado
													</span>
												) : (
													<>
														Respaldo: <strong>{coveragePct}%</strong>
													</>
												)}
											</span>
										</div>
										<div
											style={{
												height: "7px",
												borderRadius: "999px",
												background: "#e2e8f0",
												overflow: "hidden",
											}}
											aria-label={cancelled ? "Cancelado" : `Respaldo ${coveragePct}%`}
										>
											<div
												style={{
													width: cancelled ? "100%" : `${coveragePct}%`,
													height: "100%",
													borderRadius: "999px",
													background: cancelled
														? "#94a3b8"
														: coveragePct === 100
															? "#16a34a"
															: "#4f46e5",
													transition: "width 0.3s ease",
												}}
											/>
										</div>
									</div>

									{/* 1-line human summary of what to try */}
									<div
										className={`${styles.tryHint} ${cancelled ? styles.tryHintMuted : ""}`}
									>
										{tryHint}
									</div>

									{/* Direct action buttons */}
									<div
										style={{
											display: "flex",
											gap: "0.5rem",
											marginTop: "auto",
											paddingTop: "0.15rem",
											flexWrap: "wrap",
										}}
									>
										<Link
											to={`/p/${item.pid.toString()}`}
											className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
										>
											Abrir tablero
										</Link>
										{firstPending && (
											<Link
												to={`/p/${item.pid.toString()}/a/${firstPending.id.toString()}`}
												className={`${styles.btn} ${styles.btnSm}`}
												style={{
													borderColor: "var(--adenda-yellow-border)",
													background: "var(--adenda-yellow-bg)",
													color: "var(--adenda-yellow-text)",
												}}
											>
												Ver Adenda #{firstPending.id.toString()}
											</Link>
										)}
									</div>
								</div>
							)
						})}
					</div>
				)}
			</section>
		</div>
	)
}

export default Home
