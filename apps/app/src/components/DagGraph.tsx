import { type FC, useMemo } from "react"
import { type NodeView } from "../lib/adenda-client"
import { formatUsdc } from "../lib/adenda-format"
import {
	type SemaphoreColor,
	getNodeSemaphore,
	layoutAdendaGraph,
} from "../lib/adenda-graph"
import { getNodeMeta } from "../lib/adenda-meta"
import { panel } from "../styles/controles"

export interface DagGraphProps {
	projectId: bigint
	nodes: readonly NodeView[]
	selectedNodeId?: bigint | null
	onSelectNode: (nodeId: bigint) => void
	titles?: Record<string, string>
	assetSymbol?: string
	subtitle?: string
}

const SEMAPHORE_HEX: Record<
	SemaphoreColor,
	{ dot: string; border: string; bg: string }
> = {
	green: { dot: "#35a85b", border: "#86efac", bg: "#dcfce7" },
	yellow: { dot: "#b45309", border: "#fcd34d", bg: "#fef3c7" },
	red: { dot: "#991b1b", border: "#fca5a5", bg: "#fee2e2" },
	gray: { dot: "#53596a", border: "#dee1e8", bg: "#f6f7f9" },
}

const STATUS_ES: Record<string, string> = {
	Draft: "Borrador",
	Funded: "Fondeado",
	Delivered: "Entregado (7d)",
	Disputed: "En disputa",
	Approved: "Aprobado",
	Released: "Pagado",
	Cancelled: "Cancelado",
}

function truncate(text: string, maxLen: number): string {
	if (text.length <= maxLen) return text
	return `${text.slice(0, maxLen - 1)}…`
}

export const DagGraph: FC<DagGraphProps> = ({
	projectId,
	nodes,
	selectedNodeId,
	onSelectNode,
	titles,
	assetSymbol,
	subtitle,
}) => {
	const formatAmount = (amount: bigint) =>
		assetSymbol
			? `${formatUsdc(amount, { compact: true }).replace("$", "")} ${assetSymbol}`
			: formatUsdc(amount, { compact: true })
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
			<section className={`${panel} grid gap-3 md:p-6`}>
				<h2 className="m-0 font-marca text-lg font-bold text-texto">
					Mapa de entregables (DAG)
				</h2>
				<p className="m-0 rounded-control bg-fondo p-4 text-sm text-texto-secundario">
					Este proyecto aún no tiene nodos registrados.
				</p>
			</section>
		)
	}

	if (layoutResult.error || !layoutResult.layout) {
		return (
			<section className={`${panel} grid gap-3 md:p-6`}>
				<h2 className="m-0 font-marca text-lg font-bold text-texto">
					Mapa de entregables (DAG)
				</h2>
				<div
					className="rounded-control border border-riesgo-texto/20 bg-riesgo-fondo p-3 text-sm text-riesgo-texto"
					role="alert"
				>
					{layoutResult.error}
				</div>
			</section>
		)
	}

	const { layers, edges, width, height } = layoutResult.layout
	const allNodes = layers.flat()

	return (
		<section className={`${panel} grid min-w-0 gap-4 md:p-6`}>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 className="m-0 font-marca text-lg font-normal text-texto">
						Mapa de entregables
					</h2>
					<p className="mt-1 mb-0 text-xs text-texto-secundario">
						{subtitle ??
							"Haz clic en cualquier nodo para ver historial o editar sus metadatos locales."}
					</p>
				</div>
				<div className="flex flex-wrap gap-3 text-xs text-texto-secundario">
					<span className="inline-flex items-center gap-1.5">
						<span className="size-2.5 rounded-full bg-progreso" /> Aprobado /
						Pagado
					</span>
					<span className="inline-flex items-center gap-1.5">
						<span className="size-2.5 rounded-full bg-revision-texto" />{" "}
						Fondeado / Bloqueado
					</span>
					<span className="inline-flex items-center gap-1.5">
						<span className="size-2.5 rounded-full bg-riesgo-texto" /> Sin
						fondeo
					</span>
					<span className="inline-flex items-center gap-1.5">
						<span className="size-2.5 rounded-full bg-texto-secundario" />{" "}
						Cancelado
					</span>
				</div>
			</div>

			<div className="overflow-x-auto bg-fondo-niebla/60 p-3">
				<svg
					width={width}
					height={height}
					viewBox={`0 0 ${width} ${height}`}
					role="img"
					aria-label="Grafo acíclico dirigido de entregables del proyecto"
					className="block"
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
							<path d="M 0 1 L 10 5 L 0 9 z" fill="#53596a" />
						</marker>
					</defs>

					{edges.map((edge) => {
						const midX = (edge.fromX + edge.toX) / 2
						const d = `M ${edge.fromX} ${edge.fromY} C ${midX} ${edge.fromY}, ${midX} ${edge.toY}, ${edge.toX - 3} ${edge.toY}`
						return (
							<path
								key={`${edge.from}-${edge.to}`}
								d={d}
								fill="none"
								stroke="#53596a"
								strokeOpacity={0.6}
								strokeWidth={2}
								markerEnd="url(#adenda-dag-arrow)"
							/>
						)
					})}

					{allNodes.map((gNode) => {
						const node = gNode.data
						const sem = getNodeSemaphore(node)
						const palette = SEMAPHORE_HEX[sem]
						const meta = getNodeMeta(projectId, node.id)
						const title =
							titles?.[node.id.toString()] ||
							meta?.title ||
							`Entregable #${node.id.toString()}`
						const isSelected =
							selectedNodeId != null && selectedNodeId === node.id
						const statusLabel = STATUS_ES[node.status] ?? node.status

						return (
							<g
								key={gNode.id}
								transform={`translate(${gNode.x}, ${gNode.y})`}
								className="cursor-pointer"
								onClick={() => onSelectNode(node.id)}
								role="button"
								tabIndex={0}
								aria-label={`Nodo ${gNode.id}: ${title}, ${formatAmount(node.amount)}, ${statusLabel}`}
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
									rx={0}
									ry={0}
									fill={palette.bg}
									stroke={isSelected ? "#6746bd" : palette.border}
									strokeWidth={isSelected ? 2.5 : 1.5}
								/>

								<circle cx={16} cy={20} r={5.5} fill={palette.dot} />
								<text
									x={28}
									y={24}
									fontSize="12"
									fontWeight="700"
									fill="#53596a"
									fontFamily="Azeret Mono, ui-monospace, monospace"
								>
									#{gNode.id}
								</text>
								<text
									x={gNode.width - 12}
									y={24}
									fontSize="11"
									fontWeight="600"
									fill="#53596a"
									textAnchor="end"
									fontFamily="Inter, system-ui, sans-serif"
								>
									{statusLabel}
								</text>

								<text
									x={14}
									y={49}
									fontSize="14"
									fontWeight="700"
									fill="#171625"
									fontFamily="Plus Jakarta Sans, Inter, sans-serif"
								>
									{truncate(title, 20)}
								</text>

								<text
									x={14}
									y={73}
									fontSize="13"
									fontWeight="600"
									fill="#171625"
									fontFamily="Azeret Mono, ui-monospace, monospace"
								>
									{formatAmount(node.amount)}
								</text>
								<text
									x={gNode.width - 12}
									y={73}
									fontSize="11"
									fill={node.blocked ? "#78350f" : "#53596a"}
									textAnchor="end"
									fontFamily="Inter, system-ui, sans-serif"
								>
									{node.blocked
										? "Bloqueado"
										: node.status === "Draft" && node.funded_amount > 0n
											? `${formatAmount(node.funded_amount)} fond.`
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
