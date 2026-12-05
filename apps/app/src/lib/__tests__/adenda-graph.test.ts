import { describe, expect, it } from "vitest"
import {
	type GraphInputNode,
	getNodeSemaphore,
	layoutAdendaGraph,
} from "../adenda-graph"

describe("adenda-graph", () => {
	it("computes Kahn topological layers for the AndesTech 4-node DAG", () => {
		// 1 Datos -> 2 Diseño -> 3 Auditoría; 4 Redacción (independent)
		const nodes: GraphInputNode[] = [
			{
				id: 1n,
				dependencies: [],
				status: "Funded",
				amount: 40_000_000_000n,
				funded_amount: 40_000_000_000n,
				blocked: false,
			},
			{
				id: 2n,
				dependencies: [1n],
				status: "Funded",
				amount: 30_000_000_000n,
				funded_amount: 30_000_000_000n,
				blocked: true,
			},
			{
				id: 3n,
				dependencies: [2n],
				status: "Draft",
				amount: 30_000_000_000n,
				funded_amount: 0n,
				blocked: true,
			},
			{
				id: 4n,
				dependencies: [],
				status: "Released",
				amount: 15_000_000_000n,
				funded_amount: 15_000_000_000n,
				blocked: false,
			},
		]

		const layout = layoutAdendaGraph(nodes)

		expect(layout.layers).toHaveLength(3)
		expect(layout.layers[0]?.map((n) => n.id)).toEqual([1, 4])
		expect(layout.layers[1]?.map((n) => n.id)).toEqual([2])
		expect(layout.layers[2]?.map((n) => n.id)).toEqual([3])

		// Edges: 1->2, 2->3
		expect(layout.edges).toHaveLength(2)
		expect(layout.edges.map((e) => [e.from, e.to])).toEqual([
			[1, 2],
			[2, 3],
		])

		// Deterministic left-to-right X progression
		const x0 = layout.layers[0]?.[0]?.x
		const x1 = layout.layers[1]?.[0]?.x
		const x2 = layout.layers[2]?.[0]?.x
		if (x0 === undefined || x1 === undefined || x2 === undefined)
			throw new Error("expected positioned nodes in the first three layers")
		expect(x0).toBeLessThan(x1)
		expect(x1).toBeLessThan(x2)
		expect(layout.width).toBeGreaterThan(0)
		expect(layout.height).toBeGreaterThan(0)
	})

	it("rejects cyclic graphs explicitly", () => {
		const cyclic: GraphInputNode[] = [
			{
				id: 1,
				dependencies: [2],
				status: "Draft",
				amount: 100n,
				funded_amount: 0n,
				blocked: true,
			},
			{
				id: 2,
				dependencies: [1],
				status: "Draft",
				amount: 100n,
				funded_amount: 0n,
				blocked: true,
			},
		]

		expect(() => layoutAdendaGraph(cyclic)).toThrow(/cycle/i)

		const selfLoop: GraphInputNode[] = [
			{
				id: 1,
				dependencies: [1],
				status: "Draft",
				amount: 100n,
				funded_amount: 0n,
				blocked: true,
			},
		]
		expect(() => layoutAdendaGraph(selfLoop)).toThrow(/cycle/i)
	})

	it("maps node states to canonical semaphore colors", () => {
		expect(
			getNodeSemaphore({
				status: "Released",
				funded_amount: 100n,
				amount: 100n,
				blocked: false,
			}),
		).toBe("green")

		expect(
			getNodeSemaphore({
				status: "Approved",
				funded_amount: 100n,
				amount: 100n,
				blocked: false,
			}),
		).toBe("green")

		expect(
			getNodeSemaphore({
				status: "Funded",
				funded_amount: 100n,
				amount: 100n,
				blocked: false,
			}),
		).toBe("yellow")

		expect(
			getNodeSemaphore({
				status: "Draft",
				funded_amount: 50n,
				amount: 100n,
				blocked: true,
			}),
		).toBe("yellow")

		expect(
			getNodeSemaphore({
				status: "Draft",
				funded_amount: 0n,
				amount: 100n,
				blocked: true,
			}),
		).toBe("red")

		expect(
			getNodeSemaphore({
				status: "Delivered",
				funded_amount: 100n,
				amount: 100n,
				blocked: false,
			}),
		).toBe("yellow")

		expect(
			getNodeSemaphore({
				status: "Disputed",
				funded_amount: 100n,
				amount: 100n,
				blocked: false,
			}),
		).toBe("red")

		expect(
			getNodeSemaphore({
				status: "Cancelled",
				funded_amount: 0n,
				amount: 100n,
				blocked: false,
			}),
		).toBe("gray")
	})
})
