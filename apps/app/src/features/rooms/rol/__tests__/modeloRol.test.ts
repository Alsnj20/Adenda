import { describe, expect, it } from "vitest"
import {
	derivarRolEfectivo,
	navPorRol,
	puedeCrearProyectos,
} from "../modeloRol"

describe("derivarRolEfectivo", () => {
	it("admin gana siempre", () => {
		expect(derivarRolEfectivo(["provider"], true)).toBe("business")
	})
	it("prioriza business > client > arbiter > provider", () => {
		expect(derivarRolEfectivo(["provider", "arbiter"], false)).toBe("arbiter")
		expect(derivarRolEfectivo(["provider", "client", "arbiter"], false)).toBe(
			"client",
		)
		expect(derivarRolEfectivo(["provider", "business"], false)).toBe("business")
		expect(derivarRolEfectivo(["provider"], false)).toBe("provider")
	})
	it("sin membresías es cliente", () => {
		expect(derivarRolEfectivo([], false)).toBe("client")
	})
})

describe("navPorRol", () => {
	const etiquetas = (r: Parameters<typeof navPorRol>[0]) =>
		navPorRol(r).map((i) => i.etiqueta)
	it("admin", () => {
		expect(etiquetas("business")).toEqual([
			"Overview",
			"Proyectos",
			"Tesorería",
			"Squads",
			"Configuración",
		])
	})
	it("cliente", () => {
		expect(etiquetas("client")).toEqual([
			"Resumen",
			"Mis proyectos",
			"Depósitos",
			"Configuración",
		])
	})
	it("proveedor", () => {
		expect(etiquetas("provider")).toEqual([
			"Resumen",
			"Mis entregables",
			"Mis proyectos",
			"Configuración",
		])
	})
	it("árbitro", () => {
		expect(etiquetas("arbiter")).toEqual([
			"Resumen",
			"Disputas",
			"Mis proyectos",
			"Configuración",
		])
	})
	it("solo admin crea proyectos", () => {
		expect(puedeCrearProyectos("business")).toBe(true)
		expect(puedeCrearProyectos("client")).toBe(false)
	})
})
