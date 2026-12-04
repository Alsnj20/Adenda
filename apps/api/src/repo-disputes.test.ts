import { expect, test } from "bun:test"
import { mapBellDepositStatus } from "./db/repo-disputes"

test("legacy deposit responses preserve every persisted status", () => {
	for (const status of [
		"detected",
		"claimed",
		"failed",
		"review",
		"refunded",
	] as const) {
		expect(mapBellDepositStatus(status)).toBe(status)
	}
})
