import React, { useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { SignFundPanel } from "../components/SignFundPanel"
import styles from "../components/amendment.module.css"
import { useAmendment } from "../hooks/useAmendment"
import { useNotification } from "../hooks/useNotification"
import { parseAdendaError } from "../lib/adenda-errors"
import { formatDeadline, formatUsdc, shortAddr } from "../lib/adenda-format"
import {
	getAmendmentMeta,
	getNodeMeta,
	getProjectMeta,
} from "../lib/adenda-meta"

function parseBigIntParam(val: string | undefined): bigint | undefined {
	if (!val || !/^\d+$/.test(val)) return undefined
	try {
		const n = BigInt(val)
		return n > 0n ? n : undefined
	} catch {
		return undefined
	}
}

export const AmendmentPage: React.FC = () => {
	const { pid, aid } = useParams<{ pid: string; aid: string }>()
	const { addNotification } = useNotification()
	const [copiedLink, setCopiedLink] = useState(false)

	const projectId = useMemo(() => parseBigIntParam(pid), [pid])
	const amendmentId = useMemo(() => parseBigIntParam(aid), [aid])

	const {
		amendment,
		project,
		dashboard,
		muxedAddress,
		isLoading,
		isError,
		error,
		refetch,
	} = useAmendment(projectId, amendmentId)

	const projectMeta = useMemo(
		() => (projectId != null ? getProjectMeta(projectId) : null),
		[projectId],
	)

	const amendmentMeta = useMemo(
		() =>
			projectId != null && amendmentId != null
				? getAmendmentMeta(projectId, amendmentId)
				: null,
		[projectId, amendmentId],
	)

	const handleCopyLink = async () => {
		try {
			await navigator.clipboard.writeText(window.location.href)
			setCopiedLink(true)
			addNotification("Enlace de la adenda copiado para compartir.", "primary")
			setTimeout(() => setCopiedLink(false), 2000)
		} catch {
			addNotification("No se pudo copiar el enlace.", "error")
		}
	}

	if (projectId == null || amendmentId == null) {
		return (
			<div className={styles.pageContainer}>
				<div className={styles.topBar}>
					<Link to="/" className={styles.backLink}>
						← Volver al inicio
					</Link>
				</div>
				<div className={styles.errorBox} role="alert">
					<span>
						Identificador de proyecto o adenda inválido en la URL.
					</span>
				</div>
			</div>
		)
	}

	if (isLoading) {
		return (
			<div className={styles.pageContainer}>
				<div className={styles.topBar}>
					<Link to={`/p/${projectId.toString()}`} className={styles.backLink}>
						← Volver al proyecto
					</Link>
				</div>
				<div className={styles.loadingBox}>
					Cargando Adenda #{amendmentId.toString()} del Proyecto #
					{projectId.toString()} desde Stellar Testnet…
				</div>
			</div>
		)
	}

	if (isError || !amendment || !project || !dashboard) {
		const errMsg = error
			? parseAdendaError(error).message
			: "No se pudo cargar la adenda solicitada."
		return (
			<div className={styles.pageContainer}>
				<div className={styles.topBar}>
					<Link to={`/p/${projectId.toString()}`} className={styles.backLink}>
						← Volver al proyecto
					</Link>
				</div>
				<div className={styles.errorBox} role="alert">
					<span>{errMsg}</span>
				</div>
				<div>
					<button
						type="button"
						className={styles.btnSecondary}
						onClick={() => void refetch()}
					>
						Reintentar
					</button>
				</div>
			</div>
		)
	}

	const title =
		amendmentMeta?.title ||
		`Adenda #${amendmentId.toString()} · Proyecto #${projectId.toString()}`
	const rationale =
		amendmentMeta?.rationale ||
		"Propuesta de modificación contractual registrada on-chain en Adenda."

	const getNodeName = (nid: bigint): string => {
		const meta = getNodeMeta(projectId, nid)
		return meta?.title
			? `#${nid.toString()} · ${meta.title}`
			: `Nodo #${nid.toString()}`
	}

	return (
		<div className={styles.pageContainer}>
			{/* Top Navigation & Actions */}
			<div className={styles.topBar}>
				<Link to={`/p/${projectId.toString()}`} className={styles.backLink}>
					← Volver al proyecto
				</Link>

				<div className={styles.btnRow}>
					<span
						className={`${styles.statusBadge} ${amendment.executed ? styles.statusExecuted : styles.statusPending}`}
					>
						{amendment.executed
							? `✅ Ejecutada v${project.version.toString()}`
							: "⏳ Pendiente"}
					</span>

					<button
						type="button"
						className={styles.btnSecondary}
						onClick={() => void handleCopyLink()}
					>
						{copiedLink ? "Enlace copiado ✓" : "Copiar enlace"}
					</button>
				</div>
			</div>

			{/* Header Card */}
			<header className={styles.headerCard}>
				<div className={styles.headerTop}>
					<div>
						<div className={styles.projectTag}>
							{projectMeta?.name || `Proyecto #${projectId.toString()}`} · v
							{project.version.toString()}
						</div>
						<h1 className={styles.pageTitle}>{title}</h1>
					</div>
				</div>
				<p className={styles.rationale}>{rationale}</p>
			</header>

			{/* Summary of amendment.changes */}
			<section className={styles.panelCard}>
				<div className={styles.cardHeader}>
					<h2 className={styles.cardTitle}>
						Cambios propuestos ({amendment.changes.length})
					</h2>
					<span className={styles.sectionHint}>
						Fondeo adicional requerido:{" "}
						<strong>{formatUsdc(amendment.required_funding)}</strong>
					</span>
				</div>

				<div className={styles.changesList}>
					{amendment.changes.map((change, idx) => {
						const isModify = change.target != null
						const existingNode = isModify
							? dashboard.nodes.find((n) => n.id === change.target)
							: undefined

						return (
							<div key={idx} className={styles.changeItem}>
								<div className={styles.changeHeader}>
									<span>
										{isModify
											? getNodeName(change.target!)
											: `Nuevo entregable #${idx + 1}`}
									</span>
									<span
										className={
											isModify ? styles.changeBadgeMod : styles.changeBadgeNew
										}
									>
										{isModify ? "Modificación" : "Nuevo nodo"}
									</span>
								</div>

								{change.amount != null && (
									<p className={styles.changeDetail}>
										Monto:{" "}
										<strong>
											{existingNode && !amendment.executed
												? `${formatUsdc(existingNode.amount, { compact: true })} → `
												: ""}
											{formatUsdc(change.amount)}
										</strong>
									</p>
								)}

								{change.deadline != null && (
									<p className={styles.changeDetail}>
										Fecha límite:{" "}
										<strong>{formatDeadline(change.deadline)}</strong>
									</p>
								)}

								{change.payee != null && (
									<p className={styles.changeDetail}>
										Proveedor: <code>{shortAddr(change.payee)}</code>
									</p>
								)}

								{change.dependencies != null && (
									<p className={styles.changeDetail}>
										Dependencias:{" "}
										{change.dependencies.length === 0
											? "Ninguna"
											: change.dependencies
													.map((d) => `#${d.toString()}`)
													.join(", ")}
									</p>
								)}
							</div>
						)
					})}
				</div>
			</section>

			{/* Sign & Bell CAP-84 Push+Claim Panel */}
			<SignFundPanel
				projectId={projectId}
				amendmentId={amendmentId}
				project={project}
				dashboard={dashboard}
				amendment={amendment}
				muxedAddress={muxedAddress ?? ""}
				onMutated={() => void refetch()}
			/>
		</div>
	)
}
