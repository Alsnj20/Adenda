import { describe, expect, it } from "vitest"
import {
	crearBorradoresAndesTech,
	crearBorradoresMitadMitad,
	crearBorradorVacio,
	dateIsoToUnixSeconds,
	parseDepsCsv,
	resumirBorradores,
	stroopsAUdcInput,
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

	it("esquema 50/50 crea anticipo y entrega vinculados con división exacta", () => {
		const drafts = crearBorradoresMitadMitad("8000", "GPROV")
		expect(drafts).toHaveLength(2)
		expect(drafts[0]?.title).toBe("Anticipo 50%")
		expect(drafts[1]?.title).toBe("Entrega 50%")
		expect(drafts[0]?.dependenciesCsv).toBe("")
		expect(drafts[1]?.dependenciesCsv).toBe("1")
		expect(drafts[0]?.amountUsdc).toBe("4000")
		expect(drafts[1]?.amountUsdc).toBe("4000")
		expect(drafts[0]?.payee).toBe("GPROV")
		expect(drafts[1]?.payee).toBe("GPROV")
		expect(() => validarBorradoresPendientes(drafts)).not.toThrow()
		expect(resumirBorradores(drafts).tieneCiclos).toBe(false)
	})

	it("esquema 50/50 con monto impar no deja polvo (floor + resto)", () => {
		// 7 stroops -> anticipo 3, entrega 4
		const drafts = crearBorradoresMitadMitad("0.0000007", "GPROV")
		expect(drafts[0]?.amountUsdc).toBe(stroopsAUdcInput(3n))
		expect(drafts[1]?.amountUsdc).toBe(stroopsAUdcInput(4n))
		expect(drafts[0]?.amountUsdc).toBe("0.0000003")
		expect(drafts[1]?.amountUsdc).toBe("0.0000004")
	})

	it("esquema 50/50 rechaza total inválido y proveedor faltante", () => {
		expect(() => crearBorradoresMitadMitad("0", "GPROV")).toThrow(/mayor a 0/)
		expect(() => crearBorradoresMitadMitad("monto-malo", "GPROV")).toThrow()
		expect(() => crearBorradoresMitadMitad("100", "  ")).toThrow(/proveedor/)
	})
})
