import { describe, expect, it } from "vitest"
import type { Room } from "../../room-api"
import {
	calcularResumenProyectoSala,
	construirNodosGrafoSala,
	describirWalletSala,
	normalizarEstadoNodo,
	tiempoRevisionRestante,
} from "../modeloProyectoSala"

const salaBase: Room = {
	projectId: "proj-1",
	name: "Andes Demo",
	status: "active",
	role: "business",
	chainProjectId: "7",
	contractId: "CDGJM3KZCN2FHLJBKXAOYCESV777JIN4YG6W74V3HOHAV5LSBUSL2GJD",
	wallets: ["GADMIN11111111111111111111111111111111111111111111111111"],
	members: [
		{
			userId: "u1",
			email: "empresa@adenda.test",
			role: "business",
			wallets: ["GADMIN11111111111111111111111111111111111111111111111111"],
		},
		{
			userId: "u2",
			email: "cliente@adenda.test",
			role: "client",
			wallets: ["GCLIENT1111111111111111111111111111111111111111111111111"],
		},
	],
	scope: {
		revision: 1,
		hash: "abc",
		accepted: true,
		scope: {
			description: "Implementación",
			payoutMode: "ByDeliverable",
			admin: "GADMIN11111111111111111111111111111111111111111111111111",
			funder: "GCLIENT1111111111111111111111111111111111111111111111111",
			deliverables: [
				{
					title: "Diseño",
					description: "UI",
					payee: "GPROV111111111111111111111111111111111111111111111111111",
					amount: "10000000",
					deadline: "1800000000",
					dependencies: [],
				},
				{
					title: "Frontend",
					description: "React",
					payee: "GPROV111111111111111111111111111111111111111111111111111",
					amount: "20000000",
					deadline: "1800100000",
					dependencies: ["1"],
				},
			],
		},
	},
	dashboard: {
		budget: "30000000",
		funded: "15000000",
		coverage_bps: 5000,
	},
	deliverables: [
		{
			id: "1",
			title: "Diseño",
			status: "Released",
			amount: "10000000",
			fundedAmount: "10000000",
			deadline: "1800000000",
			dependencies: [],
			blocked: false,
		},
		{
			id: "2",
			title: "Frontend",
			status: "Delivered",
			amount: "20000000",
			fundedAmount: "5000000",
			deadline: "1800100000",
			dependencies: ["1"],
			blocked: false,
			reviewDeadline: "1800200000",
		},
	],
}

describe("modeloProyectoSala", () => {
	it("normaliza estados de entregable a valores NodeStatus", () => {
		expect(normalizarEstadoNodo("released")).toBe("Released")
		expect(normalizarEstadoNodo("DISPUTED")).toBe("Disputed")
		expect(normalizarEstadoNodo("desconocido")).toBe("Draft")
	})

	it("construye nodos del grafo DAG desde entregables reales y conserva títulos y dependencias", () => {
		const res = construirNodosGrafoSala(salaBase)
		expect(res.desdeAlcance).toBe(false)
		expect(res.nodes).toHaveLength(2)
		expect(res.nodes[1]?.dependencies).toEqual([1])
		expect(res.titles["1"]).toBe("Diseño")
		expect(res.titles["2"]).toBe("Frontend")
	})

	it("construye vista previa del DAG desde scope cuando la sala está en borrador", () => {
		const borrador: Room = {
			...salaBase,
			status: "draft",
			chainProjectId: null,
			dashboard: undefined,
			deliverables: [],
		}
		const res = construirNodosGrafoSala(borrador)
		expect(res.desdeAlcance).toBe(true)
		expect(res.nodes).toHaveLength(2)
		expect(res.nodes[1]?.dependencies).toEqual([1])
		expect(res.nodes[1]?.blocked).toBe(true)
	})

	it("calcula KPIs reales del proyecto desde dashboard y entregables", () => {
		const kpis = calcularResumenProyectoSala(salaBase)
		expect(kpis.presupuesto).toBe(30000000n)
		expect(kpis.asegurado).toBe(15000000n)
		expect(kpis.pagado).toBe(10000000n)
		expect(kpis.porFondear).toBe(15000000n)
		expect(kpis.coberturaPct).toBe(50)
		expect(kpis.enRevision).toBe(1)
		expect(kpis.completados).toBe(1)
		expect(kpis.totalEntregables).toBe(2)
	})

	it("resuelve el correo y rol del miembro a partir de su wallet", () => {
		expect(
			describirWalletSala(
				salaBase,
				"GCLIENT1111111111111111111111111111111111111111111111111",
			),
		).toBe("cliente@adenda.test (Cliente)")
	})

	it("formatea la cuenta regresiva de la ventana de revisión de 7 días", () => {
		expect(tiempoRevisionRestante("1000", 1500)).toContain("vencida")
		expect(tiempoRevisionRestante("100000", 10000)).toBe(
			"Revisión automática en 1d 1h",
		)
	})
})
