import { useQuery } from "@tanstack/react-query"
import React, { useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import styles from "../components/adenda.module.css"
import { useNotification } from "../hooks/useNotification"
import { contractConfigQueryKey } from "../hooks/useRole"
import { useWallet } from "../hooks/useWallet"
import { deriveMuxedContractAddress } from "../lib/adenda-bell"
import {
	type ContractConfig,
	type PayoutMode,
	addNode,
	createProject,
	getAdendaConfig,
	getConfig,
} from "../lib/adenda-client"
import { parseAdendaError } from "../lib/adenda-errors"
import { parseUsdc, shortAddr } from "../lib/adenda-format"
import { sha256Hex } from "../lib/adenda-hash"
import { saveNodeMetaApi, saveProjectMetaApi } from "../lib/adenda-api"
import { ANDESTECH_PRESET } from "../lib/adenda-meta"

interface NodeDraft {
	localId: number
	title: string
	description: string
	payee: string
	amountUsdc: string
	deadlineDate: string
	dependenciesCsv: string
	createdNodeId?: bigint
}

function futureDateIso(daysFromNow: number): string {
	const d = new Date(Date.now() + daysFromNow * 86_400_000)
	return d.toISOString().slice(0, 10)
}

function dateIsoToUnixSeconds(dateStr: string): bigint {
	const ms = Date.parse(`${dateStr}T23:59:59Z`)
	if (Number.isNaN(ms)) {
		throw new Error(`Fecha inválida: "${dateStr}"`)
	}
	return BigInt(Math.floor(ms / 1000))
}

function parseDepsCsv(csv: string): bigint[] {
	const trimmed = csv.trim()
	if (!trimmed) return []
	return trimmed
		.split(",")
		.map((part) => part.trim())
		.filter(Boolean)
		.map((part) => {
			if (!/^\d+$/.test(part)) {
				throw new Error(`Dependencia inválida: "${part}" (usa IDs numéricos)`)
			}
			return BigInt(part)
		})
}

const SetupPage: React.FC = () => {
	const navigate = useNavigate()
	const { address, signTransaction, updateBalances } = useWallet()
	const { addNotification } = useNotification()
	const cfg = getAdendaConfig()
	const env = (import.meta.env ?? {}) as Record<string, string | undefined>

	const { data: contractConfig } = useQuery<ContractConfig>({
		queryKey: contractConfigQueryKey(),
		enabled: Boolean(cfg.adendaContractId),
		staleTime: 5 * 60_000,
		queryFn: () => getConfig(),
	})

	const officialUsdc = contractConfig?.usdc || cfg.usdcContractId || ""

	const [step, setStep] = useState<1 | 2 | 3>(1)

	const [projectName, setProjectName] = useState("")
	const [clientName, setClientName] = useState("")
	const [projectDesc, setProjectDesc] = useState("")
	const [funder, setFunder] = useState("")
	const [arbiter, setArbiter] = useState(env.PUBLIC_DEMO_ARBITER || "")
	const [payoutMode, setPayoutMode] = useState<PayoutMode>("ByDeliverable")
	const [createdProjectId, setCreatedProjectId] = useState<bigint | null>(null)
	const [creatingProject, setCreatingProject] = useState(false)

	const [nodeDrafts, setNodeDrafts] = useState<NodeDraft[]>([
		{
			localId: 1,
			title: "",
			description: "",
			payee: "",
			amountUsdc: "1000",
			deadlineDate: futureDateIso(30),
			dependenciesCsv: "",
		},
	])
	const [addingNodes, setAddingNodes] = useState(false)
	const [progressMsg, setProgressMsg] = useState<string | null>(null)
	const [errorMsg, setErrorMsg] = useState<string | null>(null)

	const handleLoadAndesTechPreset = () => {
		setProjectName(ANDESTECH_PRESET.project.name)
		setClientName(ANDESTECH_PRESET.project.client)
		setProjectDesc(ANDESTECH_PRESET.project.description ?? "")
		setFunder(env.PUBLIC_DEMO_CLIENTE || "")
		setArbiter(env.PUBLIC_DEMO_ARBITER || "")

		const presetPayees = [
			env.PUBLIC_DEMO_DATOS || "",
			env.PUBLIC_DEMO_DISENO || "",
			env.PUBLIC_DEMO_AUDITORIA || "",
			env.PUBLIC_DEMO_REDACCION || "",
		]
		const presetDeps = ["", "1", "1, 2", ""]
		const presetDays = [30, 45, 60, 40]

		setNodeDrafts(
			ANDESTECH_PRESET.nodes.map((n, idx) => ({
				localId: n.nid,
				title: n.title,
				description: n.description ?? "",
				payee: presetPayees[idx] ?? "",
				amountUsdc: String(n.defaultAmountUsdc),
				deadlineDate: futureDateIso(presetDays[idx] ?? 30),
				dependenciesCsv: presetDeps[idx] ?? "",
			})),
		)

		setErrorMsg(null)
		addNotification(
			"Plantilla AndesTech (Portal Minero) cargada con 4 entregables.",
			"success",
		)
	}

	const handleCreateProject = async (e: React.FormEvent) => {
		e.preventDefault()
		setErrorMsg(null)

		if (!address) {
			setErrorMsg("Selecciona un actor Testnet arriba (será el Admin / PM del proyecto).")
			return
		}
		if (!funder.trim()) {
			setErrorMsg("Ingresa la dirección Stellar (G…) del Funder / Cliente.")
			return
		}

		setCreatingProject(true)
		try {
			const trimmedName = projectName.trim()
			const trimmedClient = clientName.trim()
			const trimmedDesc = projectDesc.trim()
			const metaHash =
				trimmedName || trimmedClient || trimmedDesc
					? await sha256Hex({
							name: trimmedName,
							client: trimmedClient || shortAddr(funder.trim()),
							description: trimmedDesc,
						})
					: null
			const { projectId, txHash } = await createProject({
				admin: address,
				funder: funder.trim(),
				arbiter: arbiter.trim() || null,
				payoutMode,
				metaHash,
				signTransaction,
			})
			setCreatedProjectId(projectId)

			await saveProjectMetaApi(Number(projectId), {
				name: trimmedName || `Proyecto #${projectId.toString()}`,
				client: trimmedClient || shortAddr(funder.trim()),
				description: trimmedDesc || undefined,
				createdAt: new Date().toISOString(),
			})

			addNotification(
				`Proyecto #${projectId.toString()} creado en Stellar.`,
				"success",
				{ txHash },
			)
			void updateBalances()
			setStep(2)
		} catch (err) {
			const parsed = parseAdendaError(err)
			setErrorMsg(parsed.message)
			addNotification(parsed.message, "error")
		} finally {
			setCreatingProject(false)
		}
	}

	const updateDraft = (index: number, patch: Partial<NodeDraft>) => {
		setNodeDrafts((prev) =>
			prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
		)
	}

	const addDraftRow = () => {
		setNodeDrafts((prev) => [
			...prev,
			{
				localId: prev.length + 1,
				title: "",
				description: "",
				payee: "",
				amountUsdc: "1000",
				deadlineDate: futureDateIso(30),
				dependenciesCsv: "",
			},
		])
	}

	const removeDraftRow = (index: number) => {
		setNodeDrafts((prev) => prev.filter((_, i) => i !== index))
	}

	const handleAddAllNodes = async (e: React.FormEvent) => {
		e.preventDefault()
		setErrorMsg(null)

		if (createdProjectId == null) {
			setErrorMsg("Primero crea el proyecto en el Paso 1.")
			return
		}

		const pendingDrafts = nodeDrafts.filter((d) => d.createdNodeId == null)
		if (pendingDrafts.length === 0) {
			setStep(3)
			return
		}

		try {
			for (const d of pendingDrafts) {
				if (!d.payee.trim()) {
					throw new Error(
						`Falta la dirección del proveedor en "${d.title || `Nodo #${d.localId}`}".`,
					)
				}
				const amt = parseUsdc(d.amountUsdc)
				if (amt <= 0n) {
					throw new Error(
						`El monto debe ser mayor a 0 en "${d.title || `Nodo #${d.localId}`}".`,
					)
				}
				dateIsoToUnixSeconds(d.deadlineDate)
				parseDepsCsv(d.dependenciesCsv)
			}
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : String(err))
			return
		}

		if (!address) {
			setErrorMsg("Selecciona un actor Testnet o conecta tu wallet para continuar.")
			return
		}

		setAddingNodes(true)
		try {
			const total = nodeDrafts.length

			let lastHash: string | undefined
			for (let idx = 0; idx < nodeDrafts.length; idx++) {
				const draft = nodeDrafts[idx]
				if (!draft || draft.createdNodeId != null) continue

				setProgressMsg(
					`Firmando y registrando entregable ${idx + 1} de ${total}: ${draft.title || `Nodo #${idx + 1}`}...`,
				)

				const amount = parseUsdc(draft.amountUsdc)
				const deadline = dateIsoToUnixSeconds(draft.deadlineDate)
				const dependencies = parseDepsCsv(draft.dependenciesCsv)
				const nodeTitle = draft.title.trim() || `Entregable #${idx + 1}`
				const nodeDesc = draft.description.trim()
				const nodeMetaHash = await sha256Hex({
					pid: Number(createdProjectId),
					nid: idx + 1,
					title: nodeTitle,
					description: nodeDesc,
					evidenceURIs: [],
				})

				const { nodeId, txHash } = await addNode({
					projectId: createdProjectId,
					payee: draft.payee.trim(),
					amount,
					deadline,
					dependencies,
					metaHash: nodeMetaHash,
					admin: address,
					signTransaction,
				})
				lastHash = txHash

				await saveNodeMetaApi(Number(createdProjectId), Number(nodeId), {
					title: draft.title.trim() || `Entregable #${nodeId.toString()}`,
					description: nodeDesc || undefined,
					evidenceURIs: [],
				})

				setNodeDrafts((prev) =>
					prev.map((item, i) =>
						i === idx ? { ...item, createdNodeId: nodeId } : item,
					),
				)
			}

			setProgressMsg(null)
			addNotification(
				`Todos los entregables fueron registrados en el Proyecto #${createdProjectId.toString()}.`,
				"success",
				lastHash ? { txHash: lastHash } : undefined,
			)
			void updateBalances()
			setStep(3)
		} catch (err) {
			const parsed = parseAdendaError(err)
			setErrorMsg(parsed.message)
			setProgressMsg(null)
			addNotification(parsed.message, "error")
		} finally {
			setAddingNodes(false)
		}
	}

	const genesisBellAddress = useMemo(() => {
		if (createdProjectId == null || !cfg.adendaContractId) return null
		try {
			return deriveMuxedContractAddress(
				cfg.adendaContractId,
				createdProjectId,
				0n,
			)
		} catch {
			return null
		}
	}, [cfg.adendaContractId, createdProjectId])

	const handleCopyBell = async () => {
		if (!genesisBellAddress) return
		try {
			await navigator.clipboard.writeText(genesisBellAddress)
			addNotification("Dirección Genesis Bell W… copiada.", "success")
		} catch {
			addNotification("No se pudo copiar la dirección.", "error")
		}
	}

	return (
		<div className={styles.pageStack}>
			<div className={styles.pageHeader}>
				<div>
					<div className={styles.pageTitleRow}>
						<h1 className={styles.pageTitle}>Configurar nuevo proyecto</h1>
					</div>
					<p className={styles.sectionSubtitle}>
						Crea el contrato base en Stellar, define los entregables del DAG y
						obtén la dirección Genesis Bell <code>W(pid, 0)</code>.
					</p>
				</div>
				<div className={styles.headerActions}>
					{step === 1 && (
						<button
							type="button"
							className={`${styles.btn} ${styles.btnPrimary}`}
							onClick={handleLoadAndesTechPreset}
						>
							Cargar plantilla AndesTech (Portal Minero)
						</button>
					)}
					<Link to="/" className={styles.btn}>
						Volver al inicio
					</Link>
				</div>
			</div>

			<div className={styles.stepper} aria-label="Pasos de configuración">
				<span
					className={`${styles.stepItem} ${
						step === 1 ? styles.stepActive : styles.stepDone
					}`}
				>
					1. Crear proyecto
				</span>
				<span
					className={`${styles.stepItem} ${
						step === 2 ? styles.stepActive : step > 2 ? styles.stepDone : ""
					}`}
				>
					2. Agregar entregables (DAG)
				</span>
				<span
					className={`${styles.stepItem} ${step === 3 ? styles.stepActive : ""}`}
				>
					3. Bóveda Genesis Bell W…
				</span>
			</div>

			{errorMsg && (
				<div className={`${styles.alertBox} ${styles.alertError}`} role="alert">
					{errorMsg}
				</div>
			)}

			{step === 1 && (
				<form onSubmit={handleCreateProject} className={styles.sectionCard}>
					<div className={styles.sectionHeader}>
						<div>
							<h2 className={styles.sectionTitle}>
								Paso 1 · Parámetros del proyecto
							</h2>
							<p className={styles.sectionSubtitle}>
								Tu wallet conectada actuará como <strong>Admin / PM</strong>.
							</p>
						</div>
					</div>

					<div className={styles.formGrid}>
						<div className={styles.field}>
							<label className={styles.label} htmlFor="setup-admin">
								Admin / PM (wallet conectada)
							</label>
							<input
								id="setup-admin"
								type="text"
								value={address || ""}
								placeholder="Conecta Freighter arriba"
								readOnly
								disabled
							/>
						</div>

						<div className={styles.field}>
							<label className={styles.label} htmlFor="setup-funder">
								Dirección Funder / Cliente (G…) *
							</label>
							<input
								id="setup-funder"
								type="text"
								value={funder}
								onChange={(e) => setFunder(e.target.value)}
								placeholder="G..."
								required
							/>
						</div>

						<div className={styles.field}>
							<label className={styles.label} htmlFor="setup-arbiter">
								Árbitro Neutral (Dispute Resolver · opcional)
							</label>
							<input
								id="setup-arbiter"
								type="text"
								value={arbiter}
								onChange={(e) => setArbiter(e.target.value)}
								placeholder="G... (vacío para solo 2-de-2 PM + Cliente)"
							/>
						</div>

						<div className={styles.field}>
							<label className={styles.label} htmlFor="setup-token">
								Token USDC oficial del contrato (solo lectura)
							</label>
							<input
								id="setup-token"
								type="text"
								value={officialUsdc}
								placeholder="Cargando desde get_config()..."
								readOnly
								disabled
							/>
						</div>

						<div className={styles.field}>
							<label className={styles.label} htmlFor="setup-name">
								Nombre del proyecto (off-chain)
							</label>
							<input
								id="setup-name"
								type="text"
								value={projectName}
								onChange={(e) => setProjectName(e.target.value)}
								placeholder="Ej. AndesTech — Portal Minero"
							/>
						</div>

						<div className={styles.field}>
							<label className={styles.label} htmlFor="setup-client">
								Nombre del cliente (off-chain)
							</label>
							<input
								id="setup-client"
								type="text"
								value={clientName}
								onChange={(e) => setClientName(e.target.value)}
								placeholder="Ej. Minera del Sur S.A."
							/>
						</div>
					</div>

					<div className={styles.field} style={{ marginTop: "1rem" }}>
						<span className={styles.label}>Modo de pago *</span>
						<div
							role="radiogroup"
							aria-label="Modo de pago"
							style={{
								display: "grid",
								gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
								gap: "0.75rem",
								marginTop: "0.25rem",
							}}
						>
							<label
								style={{
									display: "flex",
									alignItems: "flex-start",
									gap: "0.6rem",
									padding: "0.75rem 0.9rem",
									borderRadius: "10px",
									border:
										payoutMode === "ByDeliverable"
											? "1.5px solid var(--adenda-indigo)"
											: "1px solid var(--adenda-border)",
									background:
										payoutMode === "ByDeliverable"
											? "var(--adenda-indigo-bg)"
											: "#ffffff",
									cursor: "pointer",
								}}
							>
								<input
									type="radio"
									name="payoutMode"
									value="ByDeliverable"
									checked={payoutMode === "ByDeliverable"}
									onChange={() => setPayoutMode("ByDeliverable")}
									style={{ marginTop: "0.2rem" }}
								/>
								<span>
									<strong>Por entregables (ByDeliverable)</strong>
									<span
										className={styles.helperText}
										style={{ display: "block", marginTop: "0.2rem" }}
									>
										Cada entregable aprobado se cobra por separado.
									</span>
								</span>
							</label>

							<label
								style={{
									display: "flex",
									alignItems: "flex-start",
									gap: "0.6rem",
									padding: "0.75rem 0.9rem",
									borderRadius: "10px",
									border:
										payoutMode === "AllOrNothing"
											? "1.5px solid var(--adenda-indigo)"
											: "1px solid var(--adenda-border)",
									background:
										payoutMode === "AllOrNothing"
											? "var(--adenda-indigo-bg)"
											: "#ffffff",
									cursor: "pointer",
								}}
							>
								<input
									type="radio"
									name="payoutMode"
									value="AllOrNothing"
									checked={payoutMode === "AllOrNothing"}
									onChange={() => setPayoutMode("AllOrNothing")}
									style={{ marginTop: "0.2rem" }}
								/>
								<span>
									<strong>Todo o nada (AllOrNothing)</strong>
									<span
										className={styles.helperText}
										style={{ display: "block", marginTop: "0.2rem" }}
									>
										Solo se libera cuando el 100% de entregables están aprobados.
									</span>
								</span>
							</label>
						</div>
					</div>

					<div className={styles.field} style={{ marginTop: "1rem" }}>
						<label className={styles.label} htmlFor="setup-desc">
							Descripción (off-chain)
						</label>
						<textarea
							id="setup-desc"
							rows={2}
							className={styles.textarea}
							value={projectDesc}
							onChange={(e) => setProjectDesc(e.target.value)}
							placeholder="Alcance general del proyecto..."
						/>
					</div>

					<div
						style={{
							display: "flex",
							justifyContent: "flex-end",
							gap: "0.75rem",
							marginTop: "1.25rem",
						}}
					>
						<button
							type="submit"
							className={`${styles.btn} ${styles.btnPrimary}`}
							disabled={creatingProject || !address}
						>
							{creatingProject
								? "Creando proyecto en Stellar..."
								: "Crear proyecto y continuar →"}
						</button>
					</div>
				</form>
			)}

			{step === 2 && createdProjectId != null && (
				<form onSubmit={handleAddAllNodes} className={styles.sectionCard}>
					<div className={styles.sectionHeader}>
						<div>
							<h2 className={styles.sectionTitle}>
								Paso 2 · Entregables del Proyecto #{createdProjectId.toString()}
							</h2>
							<p className={styles.sectionSubtitle}>
								Los nodos se registran secuencialmente on-chain con{" "}
								<code>add_node</code> (IDs 1, 2, 3…).
							</p>
						</div>
						<button
							type="button"
							className={`${styles.btn} ${styles.btnSm}`}
							onClick={addDraftRow}
							disabled={addingNodes}
						>
							+ Agregar nodo
						</button>
					</div>

					{progressMsg && (
						<div
							className={`${styles.alertBox} ${styles.alertSuccess}`}
							style={{ marginBottom: "1rem" }}
						>
							{progressMsg}
						</div>
					)}

					<div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
						{nodeDrafts.map((draft, idx) => {
							const isDone = draft.createdNodeId != null
							return (
								<div key={idx} className={styles.nodeDraftRow}>
									<div className={styles.sectionHeader} style={{ marginBottom: 0 }}>
										<div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
											<strong>Nodo #{idx + 1}</strong>
											{isDone && (
												<span className={`${styles.badge} ${styles.badgeGreen}`}>
													Registrado (#{draft.createdNodeId?.toString()})
												</span>
											)}
										</div>
										{!isDone && nodeDrafts.length > 1 && (
											<button
												type="button"
												className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
												onClick={() => removeDraftRow(idx)}
												disabled={addingNodes}
											>
												Quitar
											</button>
										)}
									</div>

									<div className={styles.formGrid}>
										<div className={styles.field}>
											<label className={styles.label}>Título (off-chain)</label>
											<input
												type="text"
												value={draft.title}
												onChange={(e) =>
													updateDraft(idx, { title: e.target.value })
												}
												placeholder="Ej. Datos, Diseño UI..."
												disabled={isDone || addingNodes}
											/>
										</div>

										<div className={styles.field}>
											<label className={styles.label}>
												Proveedor / Payee (G…) *
											</label>
											<input
												type="text"
												value={draft.payee}
												onChange={(e) =>
													updateDraft(idx, { payee: e.target.value })
												}
												placeholder="G..."
												required
												disabled={isDone || addingNodes}
											/>
										</div>

										<div className={styles.field}>
											<label className={styles.label}>Monto (USDC) *</label>
											<input
												type="text"
												value={draft.amountUsdc}
												onChange={(e) =>
													updateDraft(idx, { amountUsdc: e.target.value })
												}
												placeholder="4000"
												required
												disabled={isDone || addingNodes}
											/>
										</div>

										<div className={styles.field}>
											<label className={styles.label}>Fecha límite *</label>
											<input
												type="date"
												value={draft.deadlineDate}
												onChange={(e) =>
													updateDraft(idx, { deadlineDate: e.target.value })
												}
												required
												disabled={isDone || addingNodes}
											/>
										</div>

										<div className={styles.field}>
											<label className={styles.label}>
												Dependencias (IDs separados por coma)
											</label>
											<input
												type="text"
												value={draft.dependenciesCsv}
												onChange={(e) =>
													updateDraft(idx, { dependenciesCsv: e.target.value })
												}
												placeholder="Ej. 1, 2 (vacío si raíz)"
												disabled={isDone || addingNodes}
											/>
										</div>
									</div>
								</div>
							)
						})}
					</div>

					<div
						style={{
							display: "flex",
							justifyContent: "space-between",
							gap: "0.75rem",
							marginTop: "1.25rem",
							flexWrap: "wrap",
						}}
					>
						<button
							type="button"
							className={styles.btn}
							onClick={() => setStep(3)}
							disabled={addingNodes}
						>
							Omitir por ahora
						</button>
						<button
							type="submit"
							className={`${styles.btn} ${styles.btnPrimary}`}
							disabled={addingNodes}
						>
							{addingNodes
								? "Registrando entregables..."
								: `Registrar ${nodeDrafts.filter((d) => d.createdNodeId == null).length} entregable(s) en Stellar →`}
						</button>
					</div>
				</form>
			)}

			{step === 3 && createdProjectId != null && (
				<section className={styles.sectionCard}>
					<div className={styles.sectionHeader}>
						<div>
							<h2 className={styles.sectionTitle}>
								¡Proyecto #{createdProjectId.toString()} listo!
							</h2>
							<p className={styles.sectionSubtitle}>
								Comparte la dirección <strong>Genesis Bell</strong> con el
								Cliente / Funder para fondear el presupuesto inicial en USDC.
							</p>
						</div>
						<span className={`${styles.badge} ${styles.badgeGreen}`}>
							On-chain v1
						</span>
					</div>

					<div className={styles.bellBanner}>
						<div className={styles.bellTopRow}>
							<strong>
								Dirección Genesis Bell W(pid={createdProjectId.toString()}, aid=0)
							</strong>
							{genesisBellAddress && (
								<button
									type="button"
									className={`${styles.btn} ${styles.btnSm}`}
									onClick={() => void handleCopyBell()}
								>
									Copiar dirección W…
								</button>
							)}
						</div>
						<div className={styles.bellAddressBox}>
							{genesisBellAddress ||
								"Configura PUBLIC_ADENDA_CONTRACT_ID para derivar la dirección W…"}
						</div>
						<div className={styles.helperText}>
							El cliente envía USDC directamente a esta dirección muxed (Push) y
							el PM reclama los depósitos hacia cada entregable desde el tablero
							(Claim).
						</div>
					</div>

					<div
						style={{
							display: "flex",
							justifyContent: "flex-end",
							gap: "0.75rem",
							marginTop: "1.25rem",
						}}
					>
						<button
							type="button"
							className={`${styles.btn} ${styles.btnPrimary}`}
							onClick={() => navigate(`/p/${createdProjectId.toString()}`)}
						>
							Abrir tablero del Proyecto #{createdProjectId.toString()} →
						</button>
					</div>
				</section>
			)}
		</div>
	)
}

export default SetupPage
