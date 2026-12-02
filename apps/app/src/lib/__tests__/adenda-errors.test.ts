import { describe, expect, it } from "vitest"
import { ADENDA_ERROR_MESSAGES, parseAdendaError } from "../adenda-errors"

const ALL_20_CODES = [
	101, 102, 103, 201, 202, 203, 301, 302, 303, 304, 305, 306, 307, 401, 402,
	403, 404, 405, 406, 407,
]

describe("adenda-errors", () => {
	it("defines Spanish messages for all 20 AdendaError codes", () => {
		expect(Object.keys(ADENDA_ERROR_MESSAGES).map(Number).sort((a, b) => a - b)).toEqual(
			ALL_20_CODES,
		)
		for (const code of ALL_20_CODES) {
			expect(ADENDA_ERROR_MESSAGES[code]).toBeTruthy()
			expect((ADENDA_ERROR_MESSAGES[code] ?? "").length).toBeGreaterThan(10)
		}
	})

	it("parses Error(Contract, #NNN) from Stellar RPC and Error instances", () => {
		const res = parseAdendaError(
			new Error("HostError: Error(Contract, #201) Event log: ..."),
		)
		expect(res.code).toBe(201)
		expect(res.message).toBe(ADENDA_ERROR_MESSAGES[201])

		const res404 = parseAdendaError({
			error: "Simulation failed: Error(Contract, #404)",
		})
		expect(res404.code).toBe(404)
		expect(res404.message).toBe(ADENDA_ERROR_MESSAGES[404])
	})

	it("handles unknown contract error codes gracefully", () => {
		const res = parseAdendaError("Error(Contract, #999)")
		expect(res.code).toBe(999)
		expect(res.message).toContain("#999")
	})

	it("falls back gracefully on wallet rejection and generic errors", () => {
		const rejected = parseAdendaError(new Error("User declined access"))
		expect(rejected.code).toBeNull()
		expect(rejected.message).toContain("cancelada")

		const generic = parseAdendaError(new Error("Something went wrong"))
		expect(generic.code).toBeNull()
		expect(generic.message).toBe("Something went wrong")

		const empty = parseAdendaError("")
		expect(empty.code).toBeNull()
		expect(empty.message).toContain("inesperado")
	})
})
