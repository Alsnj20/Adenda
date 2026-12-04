export type SemaphoreColor = "green" | "yellow" | "red" | "gray"

export interface SemaphoreInput {
	status: string
	funded_amount: bigint
	amount: bigint
	blocked: boolean
}

export interface GraphInputNode extends SemaphoreInput {
	id: bigint | number
	dependencies?: readonly (bigint | number)[]
}

export interface GraphNode<T extends GraphInputNode = GraphInputNode> {
	id: number
	layer: number
	row: number
	x: number
	y: number
	width: number
	height: number
	semaphore: SemaphoreColor
	data: T
}

export interface GraphEdge {
	from: number
	to: number
	fromX: number
	fromY: number
	toX: number
	toY: number
}

export interface GraphLayout<T extends GraphInputNode = GraphInputNode> {
	layers: GraphNode<T>[][]
	edges: GraphEdge[]
	width: number
	height: number
}

export interface GraphLayoutOptions {
	nodeWidth?: number
	nodeHeight?: number
	colGap?: number
	rowGap?: number
	padX?: number
	padY?: number
}

const DEFAULT_LAYOUT: Required<GraphLayoutOptions> = {
	nodeWidth: 184,
	nodeHeight: 84,
	colGap: 72,
	rowGap: 28,
	padX: 24,
	padY: 24,
}

/**
 * Canonical traffic-light semaphore mapping (`05-ui-spec.md` §3):
 * - `gray`: `Cancelled`
 * - `green`: `Released` or `Approved`
 * - `red`: `Disputed`, or `Draft` with `funded_amount === 0n`
 * - `yellow`: `Delivered` (7d review), `Funded`, or `Draft` with `funded_amount > 0n`, or `blocked`
 */
export function getNodeSemaphore(node: SemaphoreInput): SemaphoreColor {
	const status = node.status
	if (status === "Cancelled") return "gray"
	if (status === "Released" || status === "Approved") return "green"
	if (status === "Disputed") return "red"
	if (status === "Delivered") return "yellow"
	if (status === "Draft" && node.funded_amount === 0n) return "red"
	if (
		status === "Funded" ||
		(status === "Draft" && node.funded_amount > 0n) ||
		node.blocked
	) {
		return "yellow"
	}
	return "gray"
}

/**
 * Pure Kahn topological layering algorithm for Adenda DAGs (`N <= 20`).
 * Produces deterministic `(x, y)` SVG coordinates and directed edges.
 * Throws an explicit error if a cycle is detected.
 */
export function layoutAdendaGraph<T extends GraphInputNode>(
	nodes: readonly T[],
	opts?: GraphLayoutOptions,
): GraphLayout<T> {
	const cfg = { ...DEFAULT_LAYOUT, ...opts }

	if (nodes.length === 0) {
		return { layers: [], edges: [], width: 0, height: 0 }
	}

	const nodeById = new Map<number, T>()
	const inDegree = new Map<number, number>()
	const dependents = new Map<number, number[]>()
	const layerOf = new Map<number, number>()

	for (const node of nodes) {
		const id = Number(node.id)
		nodeById.set(id, node)
		inDegree.set(id, 0)
		dependents.set(id, [])
		layerOf.set(id, 0)
	}

	// Build edges (dep -> node)
	const rawEdges: Array<{ from: number; to: number }> = []
	for (const node of nodes) {
		const toId = Number(node.id)
		const seenDeps = new Set<number>()
		for (const rawDep of node.dependencies ?? []) {
			const fromId = Number(rawDep)
			if (seenDeps.has(fromId)) continue
			seenDeps.add(fromId)

			if (fromId === toId) {
				throw new Error(
					`Cycle detected in DAG: self-dependency on node #${toId}`,
				)
			}
			if (!nodeById.has(fromId)) continue

			dependents.get(fromId)?.push(toId)
			inDegree.set(toId, (inDegree.get(toId) ?? 0) + 1)
			rawEdges.push({ from: fromId, to: toId })
		}
	}

	// Sort adjacency lists for deterministic traversal
	for (const list of dependents.values()) {
		list.sort((a, b) => a - b)
	}

	// Kahn's queue initialized with zero in-degree nodes sorted by id
	const queue: number[] = []
	for (const [id, deg] of inDegree.entries()) {
		if (deg === 0) queue.push(id)
	}
	queue.sort((a, b) => a - b)

	let visited = 0
	while (queue.length > 0) {
		const current = queue.shift()
		if (current === undefined) break
		visited++
		const currentLayer = layerOf.get(current) ?? 0

		for (const next of dependents.get(current) ?? []) {
			const candidateLayer = currentLayer + 1
			if (candidateLayer > (layerOf.get(next) ?? 0)) {
				layerOf.set(next, candidateLayer)
			}
			const nextDeg = (inDegree.get(next) ?? 0) - 1
			inDegree.set(next, nextDeg)
			if (nextDeg === 0) {
				queue.push(next)
				queue.sort((a, b) => a - b)
			}
		}
	}

	if (visited < nodes.length) {
		throw new Error(
			"Cycle detected in DAG: graph cannot be topologically layered",
		)
	}

	// Group into layers, each sorted ascending by node id
	const maxLayer = Math.max(...layerOf.values())
	const layers: GraphNode<T>[][] = Array.from(
		{ length: maxLayer + 1 },
		() => [],
	)
	const placedById = new Map<number, GraphNode<T>>()

	for (let l = 0; l <= maxLayer; l++) {
		const idsInLayer = [...nodeById.keys()]
			.filter((id) => layerOf.get(id) === l)
			.sort((a, b) => a - b)

		idsInLayer.forEach((id, row) => {
			const data = nodeById.get(id)
			if (data === undefined) return
			const x = cfg.padX + l * (cfg.nodeWidth + cfg.colGap)
			const y = cfg.padY + row * (cfg.nodeHeight + cfg.rowGap)
			const gNode: GraphNode<T> = {
				id,
				layer: l,
				row,
				x,
				y,
				width: cfg.nodeWidth,
				height: cfg.nodeHeight,
				semaphore: getNodeSemaphore(data),
				data,
			}
			layers[l]?.push(gNode)
			placedById.set(id, gNode)
		})
	}

	// Compute deterministic edge anchor coordinates
	rawEdges.sort((a, b) => (a.from !== b.from ? a.from - b.from : a.to - b.to))
	const edges: GraphEdge[] = rawEdges.map(({ from, to }) => {
		const src = placedById.get(from)
		const dst = placedById.get(to)
		if (!src || !dst)
			throw new Error(`Graph edge references unplaced node: ${from} -> ${to}`)
		return {
			from,
			to,
			fromX: src.x + src.width,
			fromY: src.y + src.height / 2,
			toX: dst.x,
			toY: dst.y + dst.height / 2,
		}
	})

	const maxRows = Math.max(...layers.map((layer) => layer.length), 1)
	const width =
		cfg.padX * 2 + (maxLayer + 1) * cfg.nodeWidth + maxLayer * cfg.colGap
	const height =
		cfg.padY * 2 + maxRows * cfg.nodeHeight + (maxRows - 1) * cfg.rowGap

	return { layers, edges, width, height }
}
