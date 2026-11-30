import React, { useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import styles from "../components/adenda.module.css"
import {
	ADENDA_META_STORAGE_KEY,
	type ProjectMeta,
} from "../lib/adenda-meta"

function loadRecentLocalProjects(): ProjectMeta[] {
	try {
		const raw = localStorage.getItem(ADENDA_META_STORAGE_KEY)
		if (!raw) return []
		const parsed = JSON.parse(raw) as {
			projects?: Record<string, ProjectMeta>
		}
		return Object.values(parsed.projects ?? {}).sort((a, b) => b.pid - a.pid)
	} catch {
		return []
	}
}

const Home: React.FC = () => {
	const navigate = useNavigate()
	const [projectIdInput, setProjectIdInput] = useState("")
	const [inputError, setInputError] = useState<string | null>(null)

	const recentProjects = useMemo(() => loadRecentLocalProjects(), [])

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

	return (
		<div className={styles.pageStack}>
			{/* Hero */}
			<section className={styles.hero}>
				<span className={styles.heroEyebrow}>
					Stellar Bell · Protocolo 30 · CAP-84 (W…)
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
						Crear proyecto / Plantilla AndesTech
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

			{/* Recent local projects */}
			<section className={styles.sectionCard}>
				<div className={styles.sectionHeader}>
					<div>
						<h2 className={styles.sectionTitle}>Proyectos recientes locales</h2>
						<p className={styles.sectionSubtitle}>
							Proyectos guardados en este navegador (metadatos off-chain
							vinculados al contrato).
						</p>
					</div>
					<Link to="/setup" className={`${styles.btn} ${styles.btnSm}`}>
						+ Nuevo proyecto
					</Link>
				</div>

				{recentProjects.length === 0 ? (
					<div className={styles.emptyState}>
						No hay proyectos recientes guardados localmente. Crea uno nuevo con
						la plantilla <strong>AndesTech (Portal Minero)</strong> o abre un ID
						existente arriba.
					</div>
				) : (
					<div className={styles.amendmentGrid}>
						{recentProjects.map((proj) => (
							<Link
								key={proj.pid}
								to={`/p/${proj.pid}`}
								className={styles.amendmentCard}
							>
								<div className={styles.amendmentMetaRow}>
									<span className={`${styles.badge} ${styles.badgeIndigo}`}>
										Proyecto #{proj.pid}
									</span>
									<span>{proj.client || "Sin cliente"}</span>
								</div>
								<div style={{ fontWeight: 700, fontSize: "1rem" }}>
									{proj.name}
								</div>
								{proj.description && (
									<div
										style={{
											fontSize: "0.84rem",
											color: "var(--adenda-text-secondary)",
										}}
									>
										{proj.description}
									</div>
								)}
								<div
									style={{
										fontSize: "0.82rem",
										fontWeight: 600,
										color: "var(--adenda-indigo)",
										marginTop: "auto",
									}}
								>
									Abrir tablero →
								</div>
							</Link>
						))}
					</div>
				)}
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
