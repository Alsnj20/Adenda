import {
	ADENDA_ERROR_MESSAGES,
	parseAdendaError,
} from "@adenda/contracts/errors"
import { describe, expect, it } from "vitest"

const ALL_25_CODES = [
	101, 102, 103, 201, 202, 203, 301, 302, 303, 304, 305, 306, 307, 308, 309,
	401, 402, 403, 405, 406, 407, 408, 409, 410, 411,
]

describe("adenda-errors", () => {
	it("defines Spanish messages for all 25 AdendaError codes", () => {
		expect(
			Object.keys(ADENDA_ERROR_MESSAGES)
				.map(Number)
				.sort((a, b) => a - b),
		).toEqual(ALL_25_CODES)
		for (const code of ALL_25_CODES) {
			expect(ADENDA_ERROR_MESSAGES[code]).toBeTruthy()
			expect((ADENDA_ERROR_MESSAGES[code] ?? "").length).toBeGreaterThan(10)
		}
		expect(ADENDA_ERROR_MESSAGES[404]).toBeUndefined()
	})

	it("parses Error(Contract, #NNN) from Stellar RPC and Error instances", () => {
		const res = parseAdendaError(
			new Error("HostError: Error(Contract, #201) Event log: ..."),
		)
		expect(res.code).toBe(201)
		expect(res.message).toBe(ADENDA_ERROR_MESSAGES[201])

		const res308 = parseAdendaError({
			error: "Simulation failed: Error(Contract, #308)",
		})
		expect(res308.code).toBe(308)
		expect(res308.message).toBe(ADENDA_ERROR_MESSAGES[308])

		const res408 = parseAdendaError("Error(Contract, #408)")
		expect(res408.code).toBe(408)
		expect(res408.message).toBe(ADENDA_ERROR_MESSAGES[408])

		const res410 = parseAdendaError("Error(Contract, #410)")
		expect(res410.code).toBe(410)
		expect(res410.message).toBe(ADENDA_ERROR_MESSAGES[410])

		const res411 = parseAdendaError("Error(Contract, #411)")
		expect(res411.code).toBe(411)
		expect(res411.message).toBe(ADENDA_ERROR_MESSAGES[411])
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
