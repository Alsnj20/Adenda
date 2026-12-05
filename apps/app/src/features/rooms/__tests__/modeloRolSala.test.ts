import { describe, expect, it } from "vitest"
import {
	actorKeyringParaRolJoin,
	derivarRolEfectivoSala,
	navItemsPorRol,
	puedeCrearProyecto,
} from "../modeloRolSala"

describe("modeloRolSala", () => {
	it("deriva business cuando el usuario es admin de plataforma", () => {
		expect(derivarRolEfectivoSala(true, ["provider", "client"])).toBe("business")
		expect(derivarRolEfectivoSala(true, [])).toBe("business")
	})

	it("respeta prioridad business > client > arbiter > provider", () => {
		expect(derivarRolEfectivoSala(false, ["provider", "arbiter", "client"])).toBe(
			"client",
		)
		expect(derivarRolEfectivoSala(false, ["provider", "arbiter"])).toBe("arbiter")
		expect(derivarRolEfectivoSala(false, ["provider"])).toBe("provider")
		expect(derivarRolEfectivoSala(false, ["business", "client"])).toBe("business")
	})

	it("usa client por defecto cuando no hay membresias", () => {
		expect(derivarRolEfectivoSala(false, [])).toBe("client")
	})

	it("entrega navegacion adaptada para cada rol", () => {
		expect(navItemsPorRol("business").map((i) => i.etiqueta)).toEqual([
			"Overview",
			"Proyectos",
			"Tesorería",
			"Squads",
			"Configuración",
		])
		expect(navItemsPorRol("client").map((i) => i.etiqueta)).toEqual([
			"Resumen",
			"Mis proyectos",
			"Depósitos",
			"Configuración",
		])
		expect(navItemsPorRol("provider").map((i) => i.etiqueta)).toEqual([
			"Resumen",
			"Mis entregables",
			"Mis proyectos",
			"Configuración",
		])
		expect(navItemsPorRol("arbiter").map((i) => i.etiqueta)).toEqual([
			"Resumen",
			"Disputas",
			"Mis proyectos",
			"Configuración",
		])
	})

	it("solo permite crear proyectos a business", () => {
		expect(puedeCrearProyecto("business")).toBe(true)
		expect(puedeCrearProyecto("client")).toBe(false)
		expect(puedeCrearProyecto("provider")).toBe(false)
		expect(puedeCrearProyecto("arbiter")).toBe(false)
	})

	it("mapea el actor del keyring Testnet para /join/:code", () => {
		expect(actorKeyringParaRolJoin("client", 0)).toBe("cliente")
		expect(actorKeyringParaRolJoin("arbiter", 0)).toBe("arbiter")
		expect(actorKeyringParaRolJoin("provider", 0)).toBe("datos")
		expect(actorKeyringParaRolJoin("provider", 1)).toBe("diseno")
		expect(actorKeyringParaRolJoin("provider", 2)).toBe("auditoria")
		expect(actorKeyringParaRolJoin("provider", 3)).toBe("redaccion")
		expect(actorKeyringParaRolJoin("provider", 7)).toBe("datos")
	})
})
