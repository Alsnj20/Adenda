import React, { useMemo } from "react"
import type { NodeView } from "../lib/adenda-client"
import { formatUsdc } from "../lib/adenda-format"
import {
	type SemaphoreColor,
	getNodeSemaphore,
	layoutAdendaGraph,
} from "../lib/adenda-graph"
import { getNodeMeta } from "../lib/adenda-meta"
import styles from "./adenda.module.css"

export interface DagGraphProps {
	projectId: bigint
	nodes: readonly NodeView[]
	selectedNodeId?: bigint | null
	onSelectNode: (nodeId: bigint) => void
}

const SEMAPHORE_HEX: Record<
	SemaphoreColor,
	{ dot: string; border: string; bg: string }
> = {
	green: { dot: "#16a34a", border: "#86efac", bg: "#f0fdf4" },
	yellow: { dot: "#eab308", border: "#fde047", bg: "#fefce8" },
	red: { dot: "#dc2626", border: "#fca5a5", bg: "#fef2f2" },
	gray: { dot: "#64748b", border: "#cbd5e1", bg: "#f8fafc" },
}

const STATUS_ES: Record<string, string> = {
	Draft: "Borrador",
	Funded: "Fondeado",
	Delivered: "Entregado (7d)",
	Disputed: "En Disputa",
	Approved: "Aprobado",
	Released: "Pagado",
	Cancelled: "Cancelado",
}

function truncate(text: string, maxLen: number): string {
	if (text.length <= maxLen) return text
	return `${text.slice(0, maxLen - 1)}…`
}

export const DagGraph: React.FC<DagGraphProps> = ({
	projectId,
	nodes,
	selectedNodeId,
	onSelectNode,
}) => {
	const layoutResult = useMemo(() => {
		try {
			return {
				layout: layoutAdendaGraph(nodes, {
					nodeWidth: 204,
					nodeHeight: 92,
					colGap: 76,
					rowGap: 26,
					padX: 24,
					padY: 24,
				}),
				error: null as string | null,
			}
		} catch (err) {
			return {
				layout: null,
				error:
					err instanceof Error
						? err.message
						: "No se pudo calcular el grafo de dependencias.",
			}
		}
	}, [nodes])

	if (nodes.length === 0) {
		return (
			<section className={styles.sectionCard}>
				<div className={styles.sectionHeader}>
					<h2 className={styles.sectionTitle}>Grafo de entregables (DAG)</h2>
				</div>
				<div className={styles.emptyState}>
					Este proyecto aún no tiene nodos registrados.
				</div>
			</section>
		)
	}

	if (layoutResult.error || !layoutResult.layout) {
		return (
			<section className={styles.sectionCard}>
				<div className={styles.sectionHeader}>
					<h2 className={styles.sectionTitle}>Grafo de entregables (DAG)</h2>
				</div>
				<div className={`${styles.alertBox} ${styles.alertError}`}>
					{layoutResult.error}
				</div>
			</section>
		)
	}

	const { layers, edges, width, height } = layoutResult.layout
	const allNodes = layers.flat()

	return (
		<section className={styles.sectionCard}>
			<div className={styles.sectionHeader}>
				<div>
					<h2 className={styles.sectionTitle}>Grafo de entregables (DAG)</h2>
					<p className={styles.sectionSubtitle}>
						Haz clic en cualquier nodo para inspeccionar o editar sus metadatos
						off-chain.
					</p>
				</div>
				<div className={styles.dagLegend}>
					<span className={styles.dagLegendItem}>
						<span className={`${styles.dot} ${styles.dotGreen}`} /> Aprobado /
						Pagado
					</span>
					<span className={styles.dagLegendItem}>
						<span className={`${styles.dot} ${styles.dotYellow}`} /> Fondeado /
						Bloqueado
					</span>
					<span className={styles.dagLegendItem}>
						<span className={`${styles.dot} ${styles.dotRed}`} /> Sin fondeo
					</span>
					<span className={styles.dagLegendItem}>
						<span className={`${styles.dot} ${styles.dotGray}`} /> Cancelado
					</span>
				</div>
			</div>

			<div className={styles.dagViewport}>
				<svg
					width={width}
					height={height}
					viewBox={`0 0 ${width} ${height}`}
					role="img"
					aria-label="Grafo acíclico dirigido de entregables del proyecto"
					style={{ display: "block" }}
				>
					<defs>
						<marker
							id="adenda-dag-arrow"
							viewBox="0 0 10 10"
							refX="9"
							refY="5"
							markerWidth="7"
							markerHeight="7"
							orient="auto-start-reverse"
						>
							<path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
						</marker>
					</defs>

					{/* Directional Edges */}
					{edges.map((edge) => {
						const midX = (edge.fromX + edge.toX) / 2
						const d = `M ${edge.fromX} ${edge.fromY} C ${midX} ${edge.fromY}, ${midX} ${edge.toY}, ${edge.toX - 3} ${edge.toY}`
						return (
							<path
								key={`${edge.from}-${edge.to}`}
								d={d}
								fill="none"
								stroke="#94a3b8"
								strokeWidth={2}
								markerEnd="url(#adenda-dag-arrow)"
							/>
						)
					})}

					{/* Node Cards */}
					{allNodes.map((gNode) => {
						const node = gNode.data
						const sem = getNodeSemaphore(node)
						const palette = SEMAPHORE_HEX[sem]
						const meta = getNodeMeta(projectId, node.id)
						const title = meta?.title || `Entregable #${node.id.toString()}`
						const isSelected =
							selectedNodeId != null && selectedNodeId === node.id
						const statusLabel = STATUS_ES[node.status] ?? node.status

						return (
							<g
								key={gNode.id}
								transform={`translate(${gNode.x}, ${gNode.y})`}
								className={styles.dagNodeGroup}
								onClick={() => onSelectNode(node.id)}
								role="button"
								tabIndex={0}
								aria-label={`Nodo ${gNode.id}: ${title}, ${formatUsdc(node.amount, { compact: true })}, ${statusLabel}`}
								onKeyDown={(e) => {
									if (e.key === "Enter" || e.key === " ") {
										e.preventDefault()
										onSelectNode(node.id)
									}
								}}
							>
								<rect
									width={gNode.width}
									height={gNode.height}
									rx={10}
									ry={10}
									fill={palette.bg}
									stroke={isSelected ? "#4f46e5" : palette.border}
									strokeWidth={isSelected ? 2.5 : 1.5}
								/>

								{/* Status dot + ID + Status pill */}
								<circle cx={16} cy={20} r={5.5} fill={palette.dot} />
								<text
									x={28}
									y={24}
									fontSize="12"
									fontWeight="700"
									fill="#475569"
									fontFamily="Inconsolata, monospace"
								>
									#{gNode.id}
								</text>
								<text
									x={gNode.width - 12}
									y={24}
									fontSize="11"
									fontWeight="600"
									fill="#475569"
									textAnchor="end"
									fontFamily="Inter, system-ui, sans-serif"
								>
									{statusLabel}
								</text>

								{/* Title */}
								<text
									x={14}
									y={49}
									fontSize="14"
									fontWeight="700"
									fill="#0f172a"
									fontFamily="Inter, system-ui, sans-serif"
								>
									{truncate(title, 20)}
								</text>

								{/* Amount + Blocked/Funded hint */}
								<text
									x={14}
									y={73}
									fontSize="13"
									fontWeight="600"
									fill="#1e293b"
									fontFamily="Inconsolata, monospace"
								>
									{formatUsdc(node.amount, { compact: true })}
								</text>
								<text
									x={gNode.width - 12}
									y={73}
									fontSize="11"
									fill={node.blocked ? "#b45309" : "#64748b"}
									textAnchor="end"
									fontFamily="Inter, system-ui, sans-serif"
								>
									{node.blocked
										? "Bloqueado"
										: node.status === "Draft" && node.funded_amount > 0n
											? `${formatUsdc(node.funded_amount, { compact: true })} fond.`
											: node.status === "Released"
												? "Liberado"
												: ""}
								</text>
							</g>
						)
					})}
				</svg>
			</div>
		</section>
	)
}

export default DagGraph
