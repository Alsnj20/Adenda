import {
	decodeMuxedContractAddress,
	decodeMuxId,
	deriveMuxedContractAddress,
	encodeMuxId,
	isValidMuxedContractAddress,
} from "@adenda/contracts/mux"
import { Address, StrKey } from "@stellar-scaffold/app-lib/sdk"
import { describe, expect, it } from "vitest"

const SAMPLE_CONTRACT_ID = StrKey.encodeContract(new Uint8Array(32).fill(0x42))

describe("adenda-bell (CAP-84 / Protocol 30)", () => {
	it("packs and unpacks (pid, aid) into a 64-bit muxId", () => {
		const muxId = encodeMuxId(1n, 0n)
		expect(muxId).toBe(1n << 32n)
		expect(decodeMuxId(muxId)).toEqual({ pid: 1n, aid: 0n })

		const muxId2 = encodeMuxId(42n, 7n)
		expect(decodeMuxId(muxId2)).toEqual({ pid: 42n, aid: 7n })

		const maxU32 = (1n << 32n) - 1n
		const maxMux = encodeMuxId(maxU32, maxU32)
		expect(decodeMuxId(maxMux)).toEqual({ pid: maxU32, aid: maxU32 })
	})

	it("rejects out-of-range pid or aid", () => {
		expect(() => encodeMuxId(-1n, 0n)).toThrow(RangeError)
		expect(() => encodeMuxId(0n, -1n)).toThrow(RangeError)
		expect(() => encodeMuxId(1n << 32n, 0n)).toThrow(RangeError)
		expect(() => encodeMuxId(0n, 1n << 32n)).toThrow(RangeError)
	})

	it("derives valid W… muxed contract addresses and roundtrips with Address.fromString", () => {
		const wGenesis = deriveMuxedContractAddress(SAMPLE_CONTRACT_ID, 1n, 0n)
		const wAmend = deriveMuxedContractAddress(SAMPLE_CONTRACT_ID, 1n, 2n)

		expect(wGenesis.startsWith("W")).toBe(true)
		expect(wAmend.startsWith("W")).toBe(true)
		expect(wGenesis).not.toBe(wAmend)

		expect(isValidMuxedContractAddress(wGenesis)).toBe(true)
		expect(isValidMuxedContractAddress(wAmend)).toBe(true)
		expect(isValidMuxedContractAddress(SAMPLE_CONTRACT_ID)).toBe(false)
		expect(isValidMuxedContractAddress("not-an-address")).toBe(false)

		// Roundtrip via SDK Address.fromString (verifies SDK >= 17.4 CAP-84 support)
		expect(Address.fromString(wAmend).toString()).toBe(wAmend)

		// Roundtrip decode back to C… + (pid, aid)
		const decoded = decodeMuxedContractAddress(wAmend)
		expect(decoded).toEqual({
			contractId: SAMPLE_CONTRACT_ID,
			muxId: encodeMuxId(1n, 2n),
			pid: 1n,
			aid: 2n,
		})
	})

	it("throws when deriving from a non-contract address", () => {
		expect(() => deriveMuxedContractAddress("invalid", 1n, 1n)).toThrow()
	})
})
