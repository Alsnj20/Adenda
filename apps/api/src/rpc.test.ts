import { expect, test } from "bun:test"
import { nativeToScVal, StrKey, xdr } from "@stellar/stellar-sdk"
import { verifyWalletMessage } from "./routes/wallets"
import { confirmedNodeEvent } from "./services/chain"

test("verifies the SEP-53 published message signature", () => {
	const address = "GBXFXNDLV4LSWA4VB7YIL5GBD7BVNR22SGBTDKMO2SBZZHDXSKZYCP7L"
	const signature =
		"fO5dbYhXUhBMhe6kId/cuVq/AfEnHRHEvsP8vXh03M1uLpi5e46yO2Q8rEBzu3feXQewcQE5GArp88u6ePK6BA=="
	expect(verifyWalletMessage(address, "Hello, World!", signature)).toBe(true)
	expect(verifyWalletMessage(address, "Different challenge", signature)).toBe(
		false,
	)
})

test("confirms dispute evidence against the exact event, project, node, and contract", async () => {
	const bytes = Buffer.alloc(32, 8)
	const contractId = StrKey.encodeContract(bytes)
	const evidenceHash = Buffer.alloc(32, 9)
	const event = new xdr.ContractEvent({
		ext: xdr.ExtensionPoint.v0(),
		contractId: new xdr.ContractId(bytes),
		type: xdr.ContractEventType.contract,
		body: xdr.ContractEventBody.v0(
			new xdr.ContractEventV0({
				topics: [
					nativeToScVal("delivery_submitted", { type: "symbol" }),
					nativeToScVal(42n, { type: "u64" }),
					nativeToScVal(1n, { type: "u64" }),
				],
				data: nativeToScVal({ evidence_hash: evidenceHash }),
			}),
		),
	})
	const fetch = globalThis.fetch
	try {
		globalThis.fetch = (async () =>
			Response.json({
				result: {
					status: "SUCCESS",
					events: { contractEventsXdr: [[event.toXDR("base64")]] },
				},
			})) as typeof globalThis.fetch
		const matched = await confirmedNodeEvent(
			"hash",
			contractId,
			"42",
			"1",
			"delivery_submitted",
		)
		expect(Buffer.from(matched?.evidence_hash as Uint8Array)).toEqual(
			evidenceHash,
		)
		expect(
			await confirmedNodeEvent(
				"hash",
				contractId,
				"42",
				"2",
				"delivery_submitted",
			),
		).toBeNull()
		expect(
			await confirmedNodeEvent(
				"hash",
				StrKey.encodeContract(Buffer.alloc(32)),
				"42",
				"1",
				"delivery_submitted",
			),
		).toBeNull()
		expect(
			await confirmedNodeEvent("hash", contractId, "42", "1", "node_disputed"),
		).toBeNull()
	} finally {
		globalThis.fetch = fetch
	}
})
