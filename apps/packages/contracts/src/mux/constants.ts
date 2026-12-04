import { StrKey } from "@stellar/stellar-sdk"

export const MAX_U32 = (1n << 32n) - 1n
export const MAX_U64 = (1n << 64n) - 1n
export const MASK_U32 = 0xffffffffn

/**
 * Pure CAP-84 helpers, moved verbatim from
 * `apps/app/src/lib/adenda-bell.ts` (single ownership now lives here).
 *
 * Pack `(pid, aid)` into a 64-bit CAP-84 muxed contract ID:
 * `muxId = (pid << 32n) | (aid & 0xffffffffn)`.
 * Both `pid` and `aid` must be in `[0, 2^32 - 1]`.
 */
export function encodeMuxId(pid: bigint, aid: bigint): bigint {
	if (pid < 0n || pid > MAX_U32) {
		throw new RangeError(`pid out of u32 range: ${pid.toString()}`)
	}
	if (aid < 0n || aid > MAX_U32) {
		throw new RangeError(`aid out of u32 range: ${aid.toString()}`)
	}
	return (pid << 32n) | (aid & MASK_U32)
}

/**
 * Unpack a 64-bit CAP-84 muxed contract ID back into `{ pid, aid }`.
 */
export function decodeMuxId(muxId: bigint): { pid: bigint; aid: bigint } {
	if (muxId < 0n || muxId > MAX_U64) {
		throw new RangeError(`muxId out of u64 range: ${muxId.toString()}`)
	}
	return {
		pid: muxId >> 32n,
		aid: muxId & MASK_U32,
	}
}

/**
 * Derive a Stellar Protocol 30 / CAP-84 muxed contract address (`W…`)
 * from a base contract address (`C…`) and `(pid, aid)`.
 */
export function deriveMuxedContractAddress(
	contractId: string,
	pid: bigint,
	aid: bigint,
): string {
	if (!StrKey.isValidContract(contractId)) {
		throw new Error(
			`Invalid Stellar contract ID (expected C…): "${contractId}"`,
		)
	}
	const muxId = encodeMuxId(pid, aid)
	const contractBytes = StrKey.decodeContract(contractId)
	const payload = new Uint8Array(40)
	payload.set(contractBytes, 0)
	new DataView(
		payload.buffer,
		payload.byteOffset,
		payload.byteLength,
	).setBigUint64(32, muxId, false)
	return StrKey.encodeMuxedContract(payload)
}

/**
 * Decode a CAP-84 muxed contract address (`W…`) into its underlying `C…` contract ID
 * and unpacked `{ pid, aid, muxId }`.
 */
export function decodeMuxedContractAddress(muxedAddress: string): {
	contractId: string
	muxId: bigint
	pid: bigint
	aid: bigint
} {
	if (!isValidMuxedContractAddress(muxedAddress)) {
		throw new Error(
			`Invalid Stellar muxed contract address (expected W…): "${muxedAddress}"`,
		)
	}
	const raw = StrKey.decodeMuxedContract(muxedAddress)
	const contractBytes = raw.subarray(0, 32)
	const muxId = new DataView(
		raw.buffer,
		raw.byteOffset,
		raw.byteLength,
	).getBigUint64(32, false)
	const { pid, aid } = decodeMuxId(muxId)
	return {
		contractId: StrKey.encodeContract(contractBytes),
		muxId,
		pid,
		aid,
	}
}

/**
 * Validate whether a string is a syntactically valid CAP-84 muxed contract StrKey (`W…`).
 */
export function isValidMuxedContractAddress(addr: string): boolean {
	return typeof addr === "string" && StrKey.isValidMuxedContract(addr)
}
