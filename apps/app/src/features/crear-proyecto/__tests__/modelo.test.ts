import { describe, expect, it } from "vitest"
import {
	crearBorradoresAndesTech,
	crearBorradorVacio,
	dateIsoToUnixSeconds,
	parseDepsCsv,
	resumirBorradores,
	validarBorradoresPendientes,
} from "../modelo"

describe("crear-proyecto modelo", () => {
	it("convierte fechas ISO válidas a segundos Unix y rechaza fechas inválidas", () => {
		expect(dateIsoToUnixSeconds("2026-12-31")).toBe(1798761599n)
		expect(() => dateIsoToUnixSeconds("fecha-mala")).toThrow(/Fecha inválida/)
	})

	it("parsea dependencias CSV y rechaza valores no numéricos", () => {
		expect(parseDepsCsv("")).toEqual([])
		expect(parseDepsCsv(" 1, 2 , 3 ")).toEqual([1n, 2n, 3n])
		expect(() => parseDepsCsv("1, abc")).toThrow(/Dependencia inválida/)
	})

	it("carga la plantilla AndesTech con 4 entregables y presupuesto esperado", () => {
		const drafts = crearBorradoresAndesTech({
			PUBLIC_DEMO_DATOS: "GDATOS",
			PUBLIC_DEMO_DISENO: "GDISENO",
			PUBLIC_DEMO_AUDITORIA: "GAUDIT",
			PUBLIC_DEMO_REDACCION: "GREDAC",
		})
		expect(drafts).toHaveLength(4)
		expect(drafts[0]?.payee).toBe("GDATOS")
		expect(drafts[2]?.dependenciesCsv).toBe("1, 2")

		const resumen = resumirBorradores(drafts)
		expect(resumen.cantidad).toBe(4)
		expect(resumen.totalStroops).toBe(115_000_000_000n)
		expect(resumen.tieneCiclos).toBe(false)
		expect(resumen.errorDependencias).toBe(false)
		expect(() => validarBorradoresPendientes(drafts)).not.toThrow()
	})

	it("valida errores de proveedor faltante y monto no positivo", () => {
		const vacio = crearBorradorVacio(1)
		expect(() => validarBorradoresPendientes([vacio])).toThrow(
			/Falta la dirección del proveedor/,
		)

		const montoCero = { ...vacio, payee: "GPROV", amountUsdc: "0" }
		expect(() => validarBorradoresPendientes([montoCero])).toThrow(
			/El monto debe ser mayor a 0/,
		)
	})

	it("detecta ciclos locales y errores de dependencias en el resumen previo", () => {
		const a = { ...crearBorradorVacio(1), title: "A", dependenciesCsv: "2" }
		const b = { ...crearBorradorVacio(2), title: "B", dependenciesCsv: "1" }
		expect(resumirBorradores([a, b]).tieneCiclos).toBe(true)

		const invalido = { ...crearBorradorVacio(1), dependenciesCsv: "x" }
		expect(resumirBorradores([invalido]).errorDependencias).toBe(true)
	})
})
