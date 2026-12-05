import { describe, expect, it } from "vitest"
import type { ProyectoListado } from "../../proyectos/useProyectos"
import {
	calcularResumenTesoreria,
	detectarCuelloDeBotella,
	detectarRolPorRuta,
	extraerIntegrantesSquad,
	filtrarEntregablesProveedor,
	rolesEnProyecto,
} from "../modelo"

function crearProyectoDemo(
	overrides?: Partial<ProyectoListado>,
): ProyectoListado {
	return {
		id: 1n,
		proyecto: {
			id: 1n,
			admin: "GADMIN00000000000000000000000000000000000000000000000001",
			funder: "GFUNDER0000000000000000000000000000000000000000000000001",
			arbiter: "GARBITER000000000000000000000000000000000000000000000001",
			version: 1n,
			node_count: 2n,
			amendment_count: 1n,
			cancelled: false,
		},
		tablero: {
			project_id: 1n,
			version: 1n,
			budget: 100_000_000_000n,
			funded: 80_000_000_000n,
			coverage_bps: 8000,
			at_risk: 1,
			nodes: [
				{
					id: 1n,
					payee: "GPAYEE10000000000000000000000000000000000000000000000001",
					amount: 40_000_000_000n,
					funded_amount: 40_000_000_000n,
					deadline: 1_800_000_000n,
					dependencies: [],
					status: "Released",
					blocked: false,
				},
				{
					id: 2n,
					payee: "GPAYEE20000000000000000000000000000000000000000000000002",
					amount: 60_000_000_000n,
					funded_amount: 40_000_000_000n,
					deadline: 1_800_086_400n,
					dependencies: [1],
					status: "Delivered",
					blocked: false,
				},
			],
		},
		adenda: {
			id: 1n,
			project_id: 1n,
			changes: [],
			required_signers: [],
			signatures: [],
			required_funding: 20_000_000_000n,
			funded_so_far: 5_000_000_000n,
			executed: false,
		},
		...overrides,
	}
}

describe("modelo de perspectiva y flujos", () => {
	it("detecta el rol segun la ruta", () => {
		expect(detectarRolPorRuta("/cliente")).toBe("cliente")
		expect(detectarRolPorRuta("/cliente/p/1")).toBe("cliente")
		expect(detectarRolPorRuta("/subcontratista/cobros")).toBe("subcontratista")
		expect(detectarRolPorRuta("/tesoreria")).toBe("empresa")
		expect(detectarRolPorRuta("/configuracion")).toBeNull()
	})

	it("calcula el resumen global de tesoreria excluyendo cancelados", () => {
		const activo = crearProyectoDemo()
		const cancelado = crearProyectoDemo({
			id: 2n,
			proyecto: { ...activo.proyecto, id: 2n, cancelled: true },
		})
		const resumen = calcularResumenTesoreria([activo, cancelado])
		expect(resumen.compromiso).toBe(100_000_000_000n)
		expect(resumen.asegurado).toBe(80_000_000_000n)
		expect(resumen.pagado).toBe(40_000_000_000n)
		expect(resumen.porCobrarCliente).toBe(15_000_000_000n)
		expect(resumen.enRevision).toBe(1)
	})

	it("extrae integrantes de squads desde proyectos y fusiona locales", () => {
		const activo = crearProyectoDemo()
		const squads = extraerIntegrantesSquad(
			[activo],
			[
				{
					id: "sq-1",
					nombre: "Elena Minera",
					rol: "Cliente",
					direccion: activo.proyecto.funder,
				},
				{
					id: "sq-2",
					nombre: "Contacto Extra",
					rol: "Encargado",
					direccion: "GEXTRA00000000000000000000000000000000000000000000000001",
				},
			],
		)
		const cliente = squads.find((s) => s.direccion === activo.proyecto.funder)
		expect(cliente?.nombre).toBe("Elena Minera")
		expect(cliente?.proyectos).toEqual([1n])
		expect(squads.some((s) => s.nombre === "Contacto Extra")).toBe(true)
	})

	it("filtra entregables de proveedor y detecta roles", () => {
		const activo = crearProyectoDemo()
		const payee2 = activo.tablero.nodes[1]?.payee
		if (!payee2) throw new Error("demo project needs a second node payee")
		const lista = filtrarEntregablesProveedor(
			[activo],
			payee2,
			() => "Portal Minero",
		)
		expect(lista).toHaveLength(1)
		expect(lista[0]?.nodo.id).toBe(2n)
		expect(rolesEnProyecto(activo, payee2)).toEqual(["Subcontratista"])
		expect(rolesEnProyecto(activo, activo.proyecto.admin)).toEqual([
			"Admin / PM",
		])
	})

	it("detecta el cuello de botella priorizando bloqueadores", () => {
		const activo = crearProyectoDemo()
		const [n0, n1] = activo.tablero.nodes
		if (!n0 || !n1) throw new Error("demo project needs 2 nodes")
		const nodos = [
			{ ...n0, id: 1n, status: "Funded" as const },
			{
				...n1,
				id: 2n,
				status: "Draft" as const,
				dependencies: [1],
			},
			{
				...n1,
				id: 3n,
				status: "Draft" as const,
				dependencies: [1],
			},
		]
		expect(detectarCuelloDeBotella(nodos)?.id).toBe(1n)
	})
})
