import { describe, expect, it } from "vitest"
import {
	agreementRoleEs,
	formatAgreementAmount,
	formatAgreementDate,
	shortAgreementHash,
} from "../AgreementPanel"

describe("AgreementPanel helpers", () => {
	it("shortens the agreement hash keeping prefix and suffix", () => {
		const hash = "a".repeat(64)
		expect(shortAgreementHash(hash)).toBe(`${"a".repeat(10)}…${"a".repeat(6)}`)
		expect(shortAgreementHash("abc")).toBe("abc")
	})

	it("labels room roles in Spanish", () => {
		expect(agreementRoleEs("business")).toBe("Empresa")
		expect(agreementRoleEs("client")).toBe("Cliente")
		expect(agreementRoleEs("provider")).toBe("Proveedor")
		expect(agreementRoleEs("arbiter")).toBe("arbiter")
	})

	it("formats stroop amounts as USDC", () => {
		expect(formatAgreementAmount("50000000")).toBe("$5.00")
		expect(formatAgreementAmount("35000000")).toBe("$3.50")
		expect(formatAgreementAmount("nope")).toBe("—")
	})

	it("formats acceptance dates and passes invalid input through", () => {
		expect(formatAgreementDate("not-a-date")).toBe("not-a-date")
		expect(formatAgreementDate("2026-12-01T00:00:00.000Z")).not.toBe(
			"2026-12-01T00:00:00.000Z",
		)
	})
})
