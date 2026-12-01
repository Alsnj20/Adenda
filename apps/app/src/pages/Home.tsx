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
import { getProjectMeta } from "../lib/adenda-meta"

interface ProjectCardData {
	pid: bigint
	project: Project
	dashboard: ProjectDashboard
	amendments: Amendment[]
}

function getLifecyclePill(data: ProjectCardData): {
	label: string
	cls: string | undefined
} {
	const { dashboard, amendments } = data
	const nodes = dashboard.nodes
	const hasPendingAmendment = amendments.some((a) => !a.executed)

	if (nodes.length > 0 && nodes.every((n) => n.status === "Cancelled")) {
		return { label: "⚪ Cancelado", cls: styles.badgeGray }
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
		return { label: "⚠️ En Riesgo", cls: styles.badgeRed }
	}
	return { label: "🟢 En Curso", cls: styles.badgeTeal }
}

const Home: React.FC = () => {
	const navigate = useNavigate()
	const [projectIdInput, setProjectIdInput] = useState("")
	const [inputError, setInputError] = useState<string | null>(null)
	const cfg = getAdendaConfig()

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
					Stellar Bell · Protocolo 30 · CAP-84 (W…) · Firma 1-Clic Testnet
				</span>
				<h1 className={styles.heroTitle}>
					Adendas multiparte versionadas con custodia verificable en Stellar.
				</h1>
				<p className={styles.heroLead}>
					Orquesta entregables con dependencias (DAG), negocia cambios de
					alcance con firmas atómicas de todos los afectados y fondea cada
					versión mediante direcciones muxed <code>W…</code> sin perder el
					control de la bóveda USDC.
				</p>

				<div className={styles.heroActions}>
					<Link
						to="/setup"
						className={`${styles.btn} ${styles.btnPrimary}`}
						style={{ padding: "0.65rem 1.2rem", fontSize: "0.95rem" }}
					>
						+ Nuevo Proyecto (Setup)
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
							placeholder="ID de proyecto (ej. 1)"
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
							Abrir proyecto
						</button>
					</form>
				</div>

				{inputError && (
					<div style={{ color: "#fecaca", fontSize: "0.85rem" }}>
						{inputError}
					</div>
				)}
			</section>

			{/* Production Multi-Project Grid */}
			<section className={styles.sectionCard}>
				<div className={styles.sectionHeader}>
					<div>
						<h2 className={styles.sectionTitle}>
							Proyectos activos en Stellar Testnet ({onChainProjects.length})
						</h2>
						<p className={styles.sectionSubtitle}>
							Consultados en vivo desde <code>get_project_count()</code> en el
							contrato <code>{shortAddr(cfg.adendaContractId || "—")}</code>.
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
							+ Nuevo Proyecto (Setup)
						</Link>
					</div>
				</div>

				{projectsQuery.isLoading && onChainProjects.length === 0 ? (
					<div className={styles.emptyState}>
						Cargando proyectos desde Stellar Testnet RPC…
					</div>
				) : projectsQuery.isError ? (
					<div className={`${styles.alertBox} ${styles.alertError}`} role="alert">
						No se pudieron cargar los proyectos on-chain. Verifica{" "}
						<code>PUBLIC_ADENDA_CONTRACT_ID</code> y la conexión RPC.
					</div>
				) : onChainProjects.length === 0 ? (
					<div className={styles.emptyState}>
						Aún no hay proyectos registrados en este contrato. Crea uno nuevo
						con <strong>+ Nuevo Proyecto (Setup)</strong> o ejecuta el flujo CLI.
					</div>
				) : (
					<div className={styles.amendmentGrid}>
						{onChainProjects.map((item) => {
							const meta = getProjectMeta(item.pid)
							const statusPill = getLifecyclePill(item)
							const coveragePct = Math.min(
								100,
								Math.round(item.dashboard.coverage_bps / 100),
							)
							const pendingAmendments = item.amendments.filter(
								(a) => !a.executed,
							)
							const firstPending = pendingAmendments[0]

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
										<div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
											<span className={`${styles.badge} ${styles.badgeIndigo}`}>
												#{item.pid.toString()} · v
												{item.dashboard.version.toString()}
											</span>
											<span className={`${styles.badge} ${statusPill.cls}`}>
												{statusPill.label}
											</span>
										</div>
										<span style={{ fontSize: "0.76rem", color: "var(--adenda-text-muted)" }}>
											{item.dashboard.nodes.length} nodos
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
												Cobertura: <strong>{coveragePct}%</strong>
											</span>
										</div>
										<div
											style={{
												height: "7px",
												borderRadius: "999px",
												background: "#e2e8f0",
												overflow: "hidden",
											}}
											aria-label={`Cobertura ${coveragePct}%`}
										>
											<div
												style={{
													width: `${coveragePct}%`,
													height: "100%",
													borderRadius: "999px",
													background:
														coveragePct === 100 ? "#16a34a" : "#4f46e5",
													transition: "width 0.3s ease",
												}}
											/>
										</div>
									</div>

									{/* Amendments summary */}
									<div
										style={{
											fontSize: "0.8rem",
											color: "var(--adenda-text-secondary)",
											display: "flex",
											justifyContent: "space-between",
										}}
									>
										<span>
											Adendas activas:{" "}
											<strong>{pendingAmendments.length}</strong> /{" "}
											{item.amendments.length} total
										</span>
										{item.project.arbiter && (
											<span title={`Árbitro: ${item.project.arbiter}`}>
												⚖️ Con Árbitro
											</span>
										)}
									</div>

									{/* Direct action buttons */}
									<div
										style={{
											display: "flex",
											gap: "0.5rem",
											marginTop: "auto",
											paddingTop: "0.25rem",
											flexWrap: "wrap",
										}}
									>
										<Link
											to={`/p/${item.pid.toString()}`}
											className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
										>
											Abrir Tablero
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

				<div
					className={styles.alertBox}
					style={{ marginTop: "1rem", fontSize: "0.82rem" }}
				>
					<strong>Tip CLI:</strong> También puedes crear y ejecutar un flujo
					completo end-to-end en Testnet desde la terminal ejecutando{" "}
					<code>bun run apps/scripts/new-flow.ts</code>.
				</div>
			</section>

			{/* Value props */}
			<section className={styles.featureGrid}>
				<div className={styles.featureCard}>
					<h3>1. Grafo de dependencias (DAG)</h3>
					<p>
						Cada entregable declara sus dependencias on-chain. El contrato
						bloquea aprobaciones fuera de orden y muestra el semáforo en tiempo
						real.
					</p>
				</div>
				<div className={styles.featureCard}>
					<h3>2. Adendas atómicas multiparte</h3>
					<p>
						Proponer una adenda recalcula presupuesto, plazos y firmantes
						afectados. Solo cuando todos firman y se cubre el delta, el proyecto
						salta a la siguiente versión.
					</p>
				</div>
				<div className={styles.featureCard}>
					<h3>3. Custodia Bell Push+Claim (W…)</h3>
					<p>
						Cada proyecto y adenda obtiene una dirección muxed única{" "}
						<code>W(C_adenda, (pid&lt;&lt;32)|aid)</code> para recibir USDC y
						conciliar depósitos con cero ambigüedad.
					</p>
				</div>
			</section>
		</div>
	)
}

export default Home
