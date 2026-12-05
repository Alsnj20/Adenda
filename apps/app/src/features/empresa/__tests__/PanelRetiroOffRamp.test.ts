import { describe, expect, test } from "vitest"
import {
	ETIQUETA_ESTADO_RETIRO,
	PASOS_RETIRO_DEMO,
	pasoActualDeEstado,
} from "../retiroDemo"

describe("retiroDemo (lógica pura del flujo demo)", () => {
	test("cada estado interno tiene etiqueta en español", () => {
		expect(ETIQUETA_ESTADO_RETIRO).toEqual({
			started: "Iniciado",
			pending_user: "Acción pendiente en tu wallet",
			incomplete: "Datos pendientes en el anchor",
			complete: "Completado",
			failed: "Fallido",
		})
	})

	test("la línea de tiempo avanza con la máquina de estados", () => {
		expect(pasoActualDeEstado("started")).toBe(0)
		expect(pasoActualDeEstado("incomplete")).toBe(1)
		expect(pasoActualDeEstado("pending_user")).toBe(2)
		expect(pasoActualDeEstado("complete")).toBe(3)
		expect(pasoActualDeEstado("failed")).toBe(3)
	})

	test("los pasos cubren inicio, anchor, seguimiento y cierre", () => {
		expect(PASOS_RETIRO_DEMO.map((p) => p.clave)).toEqual([
			"inicio",
			"anchor",
			"seguimiento",
			"cierre",
		])
	})
})
