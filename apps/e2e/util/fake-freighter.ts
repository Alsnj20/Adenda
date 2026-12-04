import type { Page } from "@playwright/test"
import type { Keypair } from "@stellar/stellar-sdk"
import { Networks } from "@stellar/stellar-sdk"
import { KeypairSigner } from "@stellar/stellar-sdk/contract"
import { createHash } from "node:crypto"

export interface FakeFreighterOptions {
	/**
	 * What the player does when the app asks for a signature: `"approve"` signs
	 * with the keypair, `"decline"` rejects as if they clicked Reject.
	 */
	onSign: "approve" | "decline"
	network?: Networks
}

/** The message Freighter rejects with when the player declines to sign. */
export const DECLINED = "User declined access"

/**
 * Stand in for the Freighter extension, connected as `keypair`.
 *
 * Wallets Kit restores the last-used wallet and address from localStorage, and
 * `@stellar/freighter-api` talks to the extension over `window.postMessage`, so
 * an init script can play the extension's side of that conversation with no
 * change to the app. Signing happens here in Node, with the SDK's
 * `KeypairSigner`, so the secret key never enters the page.
 *
 * Returns `signRequests`: every envelope the app asked to have signed, as sent
 * (unsigned), whether it was approved or declined.
 */
export async function connectFakeFreighter(
	page: Page,
	keypair: Keypair,
	{ onSign, network = Networks.TESTNET }: FakeFreighterOptions,
) {
	const signRequests: string[] = []

	await page.exposeFunction(
		"__fakeFreighterSign",
		async (transactionXdr: string, networkPassphrase: string) => {
			signRequests.push(transactionXdr)
			if (onSign === "decline") {
				return { apiError: { code: -4, message: DECLINED } }
			}
			try {
				const { signedTxXdr } = await new KeypairSigner(
					keypair,
					networkPassphrase,
				).signTransaction(transactionXdr)
				return {
					signedTransaction: signedTxXdr,
					signerAddress: keypair.publicKey(),
				}
			} catch (e) {
				// Reply rather than throw, so the app sees a wallet error instead
				// of waiting forever for an answer
				return { apiError: { code: -1, message: `Fake Freighter: ${e}` } }
			}
		},
	)

	await page.exposeFunction("__fakeFreighterMessage", (message: string) => {
		if (onSign === "decline") return { apiError: { code: -4, message: DECLINED } }
		const digest = createHash("sha256").update("Stellar Signed Message:\n").update(message).digest()
		return {
			signedBlob: Buffer.from(keypair.sign(digest)).toString("base64"),
			signerAddress: keypair.publicKey(),
		}
	})

	await page.addInitScript(({ address, network, testnet }) => {
		type Sign = (xdr: string, passphrase: string) => Promise<object>
		const sign = (window as unknown as { __fakeFreighterSign: Sign })
			.__fakeFreighterSign
		const signMessage = (window as unknown as { __fakeFreighterMessage: (message: string) => Promise<object> })
			.__fakeFreighterMessage

		localStorage.setItem("adenda:wallet-mode:v1", "kit")
		localStorage.setItem("@StellarWalletsKit/selectedModuleId", "varial")
		localStorage.setItem("@StellarWalletsKit/activeAddress", address)
		Object.assign(window, { freighter: true })

		window.addEventListener("message", (event) => {
			const req = event.data
			if (
				event.source !== window ||
				req?.source !== "FREIGHTER_EXTERNAL_MSG_REQUEST"
			) {
				return
			}
			const reply = (payload: object) =>
				window.postMessage(
					{
						source: "FREIGHTER_EXTERNAL_MSG_RESPONSE",
						messagedId: req.messageId, // sic, freighter-api's spelling
						...payload,
					},
					window.location.origin,
				)

			switch (req.type) {
				case "REQUEST_CONNECTION_STATUS":
					return reply({ isConnected: true })
				case "REQUEST_ALLOWED_STATUS":
					return reply({ isAllowed: true })
				case "REQUEST_ACCESS":
				case "REQUEST_PUBLIC_KEY":
					return reply({ publicKey: address })
				case "REQUEST_NETWORK_DETAILS": {
					const isTestnet = network === testnet
					return reply({ networkDetails: {
						network: isTestnet ? "TESTNET" : "PUBLIC",
						networkName: isTestnet ? "Test SDF Network ; September 2015" : "Public Global Stellar Network ; September 2015",
						networkUrl: "https://horizon-testnet.stellar.org",
						networkPassphrase: network,
					} })
				}
				case "SUBMIT_BLOB":
					return void signMessage(req.blob).then(reply)
				case "SUBMIT_TRANSACTION":
					return void sign(req.transactionXdr, req.networkPassphrase).then(
						reply,
					)
				default:
					// e.g. REQUEST_NETWORK: the app then treats the network as
					// unverified, like most wallets that don't report one
					return reply({
						apiError: { code: -1, message: `Not supported: ${req.type}` },
					})
			}
		})
	}, { address: keypair.publicKey(), network, testnet: Networks.TESTNET })

	return { signRequests }
}
