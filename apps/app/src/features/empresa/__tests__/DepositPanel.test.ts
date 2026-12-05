import { describe, expect, test } from "vitest"
import {
	ETIQUETA_ESTADO_DEPOSITO,
	PASOS_DEPOSITO_DEMO,
	pasoActualDeEstadoDeposito,
} from "../depositoDemo"

describe("depositoDemo (lógica pura del flujo demo)", () => {
	test("cada estado interno tiene etiqueta en español", () => {
		expect(ETIQUETA_ESTADO_DEPOSITO).toEqual({
			started: "Iniciado",
			pending_user: "Acción pendiente en tu wallet",
			incomplete: "Datos pendientes en el anchor",
			complete: "Completado",
			failed: "Fallido",
		})
	})

	test("la línea de tiempo avanza con la máquina de estados", () => {
		expect(pasoActualDeEstadoDeposito("started")).toBe(0)
		expect(pasoActualDeEstadoDeposito("incomplete")).toBe(1)
		expect(pasoActualDeEstadoDeposito("pending_user")).toBe(2)
		expect(pasoActualDeEstadoDeposito("complete")).toBe(3)
		expect(pasoActualDeEstadoDeposito("failed")).toBe(3)
	})

	test("los pasos cubren inicio, anchor, seguimiento y cierre", () => {
		expect(PASOS_DEPOSITO_DEMO.map((p) => p.clave)).toEqual([
			"inicio",
			"anchor",
			"seguimiento",
			"cierre",
		])
	})
})
