import { Keypair, Networks } from "@stellar-scaffold/app-lib/sdk"
import { describe, expect, it } from "vitest"
import {
	assertDemoNetworkAllowed,
	authorizeSorobanEntriesWithSecrets,
	signXdrWithAdditionalSecrets,
	signXdrWithSecret,
} from "../testnet-signer"

const MAINNET = Networks.PUBLIC
const TESTNET = Networks.TESTNET
const STANDALONE = Networks.STANDALONE

describe("demo signer network guard", () => {
	it("allows Testnet and local-standalone passphrases", () => {
		expect(() => assertDemoNetworkAllowed(TESTNET)).not.toThrow()
		expect(() => assertDemoNetworkAllowed(STANDALONE)).not.toThrow()
	})

	it("refuses Mainnet and unknown passphrases with a descriptive error", () => {
		expect(() => assertDemoNetworkAllowed(MAINNET)).toThrow(
			/Demo signer refused.*must never sign Mainnet/,
		)
		expect(() => assertDemoNetworkAllowed("Test SDF Future Network")).toThrow(
			/Demo signer refused/,
		)
		expect(() => assertDemoNetworkAllowed("")).toThrow(/Demo signer refused/)
	})

	it("signXdrWithSecret refuses Mainnet before touching key material", () => {
		const secret = Keypair.random().secret()
		expect(() => signXdrWithSecret("not-a-valid-xdr", MAINNET, secret)).toThrow(
			/Demo signer refused/,
		)
	})

	it("signXdrWithSecret passes the guard on Testnet", () => {
		const secret = Keypair.random().secret()
		try {
			signXdrWithSecret("not-a-valid-xdr", TESTNET, secret)
		} catch (err) {
			// Guard passed; only the (intentionally invalid) XDR may fail.
			expect(String(err)).not.toMatch(/Demo signer refused/)
			return
		}
		throw new Error("expected XDR parsing to fail for junk input")
	})

	it("signXdrWithAdditionalSecrets refuses Mainnet", () => {
		const secret = Keypair.random().secret()
		expect(() =>
			signXdrWithAdditionalSecrets("not-a-valid-xdr", MAINNET, [secret]),
		).toThrow(/Demo signer refused/)
	})

	it("authorizeSorobanEntriesWithSecrets refuses Mainnet", async () => {
		await expect(
			authorizeSorobanEntriesWithSecrets([], [], 1, MAINNET),
		).rejects.toThrow(/Demo signer refused/)
	})

	it("authorizeSorobanEntriesWithSecrets passes Testnet through", async () => {
		await expect(
			authorizeSorobanEntriesWithSecrets([], [], 1, TESTNET),
		).resolves.toEqual([])
	})
})
