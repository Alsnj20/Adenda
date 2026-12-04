import { describe, expect, it } from "vitest"
import {
	formatBps,
	formatDeadline,
	formatUsdc,
	parseUsdc,
	shortAddr,
	USDC_DECIMALS,
	USDC_SCALE,
} from "../adenda-format"

describe("adenda-format", () => {
	it("exports 7-decimal USDC constants", () => {
		expect(USDC_DECIMALS).toBe(7)
		expect(USDC_SCALE).toBe(10_000_000n)
	})

	it("formats USDC amounts in standard and compact modes", () => {
		expect(formatUsdc(40_000_000_000n)).toBe("$4,000.00")
		expect(formatUsdc(40_000_000_000n, { compact: true })).toBe("$4,000")
		expect(formatUsdc(12_345_000n)).toBe("$1.2345")
		expect(formatUsdc(15_000_000n, { compact: true })).toBe("$1.50")
		expect(formatUsdc(0n)).toBe("$0.00")
		expect(formatUsdc(-25_000_000n)).toBe("-$2.50")
		expect(formatUsdc(50_000_000)).toBe("$5.00")
	})

	it("parses valid USDC strings strictly into 7-decimal stroops", () => {
		expect(parseUsdc("4000")).toBe(40_000_000_000n)
		expect(parseUsdc("$4,000.50")).toBe(40_005_000_000n)
		expect(parseUsdc("0.0000001")).toBe(1n)
		expect(parseUsdc("0")).toBe(0n)
	})

	it("rejects negative, empty, or malformed USDC inputs", () => {
		expect(() => parseUsdc("")).toThrow()
		expect(() => parseUsdc("   ")).toThrow()
		expect(() => parseUsdc("-10")).toThrow()
		expect(() => parseUsdc("abc")).toThrow()
		expect(() => parseUsdc("1.12345678")).toThrow()
		expect(() => parseUsdc("1.2.3")).toThrow()
	})

	it("formats basis points into percentages", () => {
		expect(formatBps(8300)).toBe("83%")
		expect(formatBps(10000)).toBe("100%")
		expect(formatBps(0)).toBe("0%")
		expect(formatBps(8350)).toBe("83.5%")
	})

	it("formats deadlines with relative days", () => {
		const nowMs = Date.UTC(2026, 11, 1) // 2026-12-01
		const future = Math.floor(Date.UTC(2026, 11, 11) / 1000)
		const past = Math.floor(Date.UTC(2026, 10, 26) / 1000)
		const today = Math.floor(nowMs / 1000)

		expect(formatDeadline(future, nowMs)).toContain("en 10d")
		expect(formatDeadline(past, nowMs)).toContain("hace 5d")
		expect(formatDeadline(today, nowMs)).toContain("hoy")
	})

	it("truncates Stellar addresses cleanly", () => {
		expect(
			shortAddr("GABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUV"),
		).toBe("GABC…STUV")
		expect(
			shortAddr("WABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRWXYZ"),
		).toBe("WABC…WXYZ")
		expect(shortAddr("SHORT")).toBe("SHORT")
	})
})
