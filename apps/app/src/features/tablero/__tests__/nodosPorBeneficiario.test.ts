import { describe, expect, it } from "vitest"
import { shortAddr } from "../../../lib/adenda-format"
import { agruparNodosPorBeneficiario } from "../nodosPorBeneficiario"

const PROVEEDOR_A = `G${"A".repeat(55)}`
const PROVEEDOR_B = `G${"B".repeat(55)}`
const DESCONOCIDA = `G${"C".repeat(55)}`

const miembros = [
	{ email: "proveedor-a@adenda.test", wallets: [PROVEEDOR_A] },
	{ email: "proveedor-b@adenda.test", wallets: [PROVEEDOR_B] },
]

describe("agruparNodosPorBeneficiario", () => {
	it("resuelve el payee conocido al email del miembro", () => {
		const grupos = agruparNodosPorBeneficiario(
			[{ payee: PROVEEDOR_A, amount: 10_000_000n }],
			miembros,
		)
		expect(grupos).toHaveLength(1)
		expect(grupos[0]?.etiqueta).toBe("proveedor-a@adenda.test")
		expect(grupos[0]?.email).toBe("proveedor-a@adenda.test")
		expect(grupos[0]?.cantidad).toBe(1)
		expect(grupos[0]?.subtotal).toBe(10_000_000n)
	})

	it("usa la dirección corta para payees desconocidos", () => {
		const grupos = agruparNodosPorBeneficiario(
			[{ payee: DESCONOCIDA, amount: 5_000_000n }],
			miembros,
		)
		expect(grupos).toHaveLength(1)
		expect(grupos[0]?.etiqueta).toBe(shortAddr(DESCONOCIDA))
		expect(grupos[0]?.email).toBeUndefined()
	})

	it("agrupa varios nodos por beneficiario con subtotal y ordena por monto", () => {
		const grupos = agruparNodosPorBeneficiario(
			[
				{ payee: PROVEEDOR_A, amount: 10_000_000n },
				{ payee: DESCONOCIDA, amount: 50_000_000n },
				{ payee: PROVEEDOR_A, amount: "20000000" },
				{ payee: PROVEEDOR_B, amount: 1_000_000n },
			],
			miembros,
		)
		expect(grupos.map((g) => g.etiqueta)).toEqual([
			shortAddr(DESCONOCIDA),
			"proveedor-a@adenda.test",
			"proveedor-b@adenda.test",
		])
		expect(grupos.map((g) => g.cantidad)).toEqual([1, 2, 1])
		expect(grupos.map((g) => g.subtotal)).toEqual([
			50_000_000n,
			30_000_000n,
			1_000_000n,
		])
	})

	it("agrupa nodos sin payee bajo Sin asignar sin romper el subtotal", () => {
		const grupos = agruparNodosPorBeneficiario(
			[
				{ payee: null, amount: 7_000_000n },
				{ payee: PROVEEDOR_B, amount: "no-numerico" },
			],
			miembros,
		)
		expect(grupos.map((g) => g.etiqueta)).toEqual([
			"Sin asignar",
			"proveedor-b@adenda.test",
		])
		expect(grupos[0]?.subtotal).toBe(7_000_000n)
		expect(grupos[1]?.subtotal).toBe(0n)
	})

	it("devuelve vacío sin nodos", () => {
		expect(agruparNodosPorBeneficiario([], miembros)).toEqual([])
	})
})
