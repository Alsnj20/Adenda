import { type FC, useId, useMemo, useState } from "react"
import { type NodeView } from "../lib/adenda-client"
import { formatUsdc } from "../lib/adenda-format"
import { layoutAdendaGraph } from "../lib/adenda-graph"
import { getNodeMeta } from "../lib/adenda-meta"
import { panel } from "../styles/controles"
import { NodoDagSvg } from "./NodoDagSvg"

export interface DagGraphProps {
	projectId: bigint
	nodes: readonly NodeView[]
	selectedNodeId?: bigint | null
	onSelectNode: (nodeId: bigint) => void
	titles?: Record<string, string>
	assetSymbol?: string
	subtitle?: string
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
	const uid = useId().replace(/:/g, "")
	const [hoveredId, setHoveredId] = useState<number | null>(null)

	const formatAmount = (amount: bigint) =>
		assetSymbol
			? `${formatUsdc(amount, { compact: true }).replace("$", "")} ${assetSymbol}`
			: formatUsdc(amount, { compact: true })

	const layoutResult = useMemo(() => {
		try {
			return {
				layout: layoutAdendaGraph(nodes, {
					nodeWidth: 232,
					nodeHeight: 108,
					colGap: 84,
					rowGap: 28,
					padX: 28,
					padY: 50,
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
			<section className={`${panel} grid gap-3 p-6`}>
				<h2 className="m-0 font-marca text-lg font-normal text-texto">
					Mapa de entregables
				</h2>
				<p className="m-0 bg-fondo-niebla p-4 text-sm text-texto-secundario">
					Este proyecto aún no tiene nodos registrados.
				</p>
			</section>
		)
	}

	if (layoutResult.error || !layoutResult.layout) {
		return (
			<section className={`${panel} grid gap-3 p-6`}>
				<h2 className="m-0 font-marca text-lg font-normal text-texto">
					Mapa de entregables
				</h2>
				<div
					className="bg-riesgo-fondo p-3 text-sm text-riesgo-texto"
					role="alert"
				>
					{layoutResult.error}
				</div>
			</section>
		)
	}

	const { layers, edges, width, height } = layoutResult.layout
	const allNodes = layers.flat()
	const focusId =
		hoveredId ?? (selectedNodeId != null ? Number(selectedNodeId) : null)
	const idsConEntrada = new Set(edges.map((e) => e.to))
	const idsConSalida = new Set(edges.map((e) => e.from))
	const idsConectados = new Set<number>()
	if (focusId) {
		idsConectados.add(focusId)
		for (const edge of edges) {
			if (edge.from === focusId) idsConectados.add(edge.to)
			if (edge.to === focusId) idsConectados.add(edge.from)
		}
	}

	const dotsId = `dag-dots-${uid}`
	const shadowId = `dag-shadow-${uid}`
	const arrowBaseId = `dag-arrow-${uid}`
	const arrowActiveId = `dag-arrow-hi-${uid}`

	return (
		<section className={`${panel} grid min-w-0 gap-5 p-5 sm:p-6`}>
			<div className="flex flex-wrap items-start justify-between gap-4">
				<div className="grid gap-1">
					<span className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
						Flujo de dependencias
					</span>
					<h2 className="m-0 font-marca text-xl font-normal text-texto">
						Mapa de entregables
					</h2>
					<p className="m-0 text-xs text-texto-secundario">
						{subtitle ??
							"Pasa el cursor o haz clic en un entregable para resaltar sus dependencias."}
					</p>
				</div>
				<div className="flex flex-wrap gap-x-4 gap-y-2 pt-1 text-xs text-texto-secundario">
					<span className="inline-flex items-center gap-1.5">
						<span className="size-2 bg-[#0e9f6e]" /> Aprobado / Pagado
					</span>
					<span className="inline-flex items-center gap-1.5">
						<span className="size-2 bg-[#d97706]" /> Fondeado / Bloqueado
					</span>
					<span className="inline-flex items-center gap-1.5">
						<span className="size-2 bg-[#e02424]" /> Sin fondeo
					</span>
					<span className="inline-flex items-center gap-1.5">
						<span className="size-2 bg-[#6b7280]" /> Cancelado
					</span>
				</div>
			</div>

			<div className="overflow-x-auto border border-solid border-borde/80 bg-[#f7f9f5]">
				<svg
					width={width}
					height={height}
					viewBox={`0 0 ${width} ${height}`}
					role="img"
					aria-label="Grafo acíclico dirigido de entregables del proyecto"
					className="block"
				>
					<defs>
						<pattern
							id={dotsId}
							width="20"
							height="20"
							patternUnits="userSpaceOnUse"
						>
							<circle cx="2" cy="2" r="1" fill="#cbd3c7" />
						</pattern>
						<filter id={shadowId} x="-10%" y="-10%" width="120%" height="130%">
							<feDropShadow
								dx="0"
								dy="3"
								stdDeviation="4"
								floodColor="#0b0d0b"
								floodOpacity="0.06"
							/>
						</filter>
						<marker
							id={arrowBaseId}
							viewBox="0 0 10 10"
							refX="8.5"
							refY="5"
							markerWidth="6.5"
							markerHeight="6.5"
							orient="auto-start-reverse"
						>
							<path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#8b9487" />
						</marker>
						<marker
							id={arrowActiveId}
							viewBox="0 0 10 10"
							refX="8.5"
							refY="5"
							markerWidth="7"
							markerHeight="7"
							orient="auto-start-reverse"
						>
							<path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0b0d0b" />
						</marker>
					</defs>

					<rect width={width} height={height} fill={`url(#${dotsId})`} />

					{layers.map((layer, colIdx) => {
						const primero = layer[0]
						if (!primero) return null
						return (
							<g key={`fase-${colIdx}`}>
								<text
									x={primero.x}
									y={24}
									fontSize="10"
									fontWeight="500"
									letterSpacing="1.4"
									fill="#6b7280"
									fontFamily="Azeret Mono, ui-monospace, monospace"
								>
									FASE {String(colIdx + 1).padStart(2, "0")}
								</text>
								<line
									x1={primero.x}
									y1={32}
									x2={primero.x + primero.width}
									y2={32}
									stroke="#dde2d9"
									strokeWidth={1}
								/>
							</g>
						)
					})}

					{edges.map((edge) => {
						const resaltada =
							focusId !== null && (edge.from === focusId || edge.to === focusId)
						const atenuada = focusId !== null && !resaltada
						const midX = (edge.fromX + edge.toX) / 2
						const d = `M ${edge.fromX} ${edge.fromY} C ${midX} ${edge.fromY}, ${midX} ${edge.toY}, ${edge.toX - 5} ${edge.toY}`
						return (
							<path
								key={`${edge.from}-${edge.to}`}
								d={d}
								fill="none"
								stroke={resaltada ? "#0b0d0b" : "#8b9487"}
								strokeOpacity={atenuada ? 0.22 : resaltada ? 1 : 0.75}
								strokeWidth={resaltada ? 2.25 : 1.5}
								markerEnd={`url(#${resaltada ? arrowActiveId : arrowBaseId})`}
							/>
						)
					})}

					{allNodes.map((gNode) => {
						const node = gNode.data
						const meta = getNodeMeta(projectId, node.id)
						const title =
							titles?.[node.id.toString()] ||
							meta?.title ||
							`Entregable #${node.id.toString()}`
						return (
							<NodoDagSvg
								key={gNode.id}
								id={gNode.id}
								x={gNode.x}
								y={gNode.y}
								width={gNode.width}
								height={gNode.height}
								node={node}
								title={title}
								amountLabel={formatAmount(node.amount)}
								shadowId={shadowId}
								isSelected={
									selectedNodeId != null && selectedNodeId === node.id
								}
								isFocus={focusId === gNode.id}
								dimmed={focusId !== null && !idsConectados.has(gNode.id)}
								tieneEntrada={idsConEntrada.has(gNode.id)}
								tieneSalida={idsConSalida.has(gNode.id)}
								onHover={setHoveredId}
								onSelect={onSelectNode}
							/>
						)
					})}
				</svg>
			</div>
		</section>
	)
}

export default DagGraph
