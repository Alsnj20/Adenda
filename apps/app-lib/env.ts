import { Networks } from "@creit.tech/stellar-wallets-kit"
const env =
	(import.meta as ImportMeta & { env?: Record<string, string | undefined> })
		.env ?? {}

type NetworkType = "mainnet" | "testnet" | "futurenet" | "local"

interface Network {
	id: NetworkType
	label: string
	passphrase: string
	rpcUrl: string
}

/**
 * The Stellar networks app-lib knows how to link to and fund on, keyed by
 * passphrase. Custom networks that `extends` one of these share its
 * passphrase, so they resolve to it too.
 */
const KNOWN_NETWORKS = {
	[Networks.PUBLIC]: "PUBLIC",
	[Networks.TESTNET]: "TESTNET",
	[Networks.FUTURENET]: "FUTURENET",
	[Networks.STANDALONE]: "LOCAL",
} as const

type StellarNetwork = (typeof KNOWN_NETWORKS)[keyof typeof KNOWN_NETWORKS]

/**
 * App-lib and the Adenda client share the configured Stellar RPC network.
 */
const stellarNetworkFor = (passphrase: string): StellarNetwork => {
	if (passphrase in KNOWN_NETWORKS) {
		return KNOWN_NETWORKS[passphrase as keyof typeof KNOWN_NETWORKS]
	}
	throw new Error(`Unsupported Stellar network passphrase: "${passphrase}".`)
}

export const networkPassphrase =
	env.PUBLIC_STELLAR_NETWORK_PASSPHRASE || Networks.TESTNET
export const rpcUrl =
	env.PUBLIC_STELLAR_RPC_URL || "https://soroban-testnet.stellar.org"
export const allowHttp =
	env.PUBLIC_STELLAR_ALLOW_HTTP === "true" ||
	networkPassphrase === Networks.STANDALONE
export const paymentAssetSymbol = env.PUBLIC_PAYMENT_ASSET_SYMBOL?.trim() || "USDC"
export const stellarNetwork = stellarNetworkFor(networkPassphrase)

const stellarEncode = (str: string) => {
	return str.replace(/\//g, "//").replace(/;/g, "/;")
}

/**
 * Stellar Lab's network state for a transaction-dashboard link. Lab also wants
 * a Horizon URL: SDF's public instance for the public networks, and the
 * quickstart container's root (where its Horizon is served) for local.
 */
const labNetwork = (): {
	host: string
	id: string
	label: string
	horizonUrl: string
} => {
	switch (stellarNetwork) {
		case "LOCAL":
			return {
				host: "http://localhost:8000/lab",
				id: "custom",
				label: "Custom",
				horizonUrl: new URL(rpcUrl).origin,
			}
		case "PUBLIC":
			return {
				host: "https://lab.stellar.org",
				id: "mainnet",
				label: "Mainnet",
				horizonUrl: "https://horizon.stellar.org",
			}
		case "FUTURENET":
			return {
				host: "https://lab.stellar.org",
				id: "futurenet",
				label: "Futurenet",
				horizonUrl: "https://horizon-futurenet.stellar.org",
			}
		case "TESTNET":
			return {
				host: "https://lab.stellar.org",
				id: "testnet",
				label: "Testnet",
				horizonUrl: "https://horizon-testnet.stellar.org",
			}
	}
}

export const labPrefix = () => {
	const lab = labNetwork()
	return `${lab.host}/transaction-dashboard?$=network$id=${lab.id}&label=${lab.label}&horizonUrl=${stellarEncode(lab.horizonUrl)}&rpcUrl=${stellarEncode(rpcUrl)}&passphrase=${stellarEncode(networkPassphrase)};`
}

const networkToId = (network: StellarNetwork): NetworkType => {
	switch (network) {
		case "PUBLIC":
			return "mainnet"
		case "TESTNET":
			return "testnet"
		case "FUTURENET":
			return "futurenet"
		case "LOCAL":
			return "local"
	}
}

export const network: Network = {
	id: networkToId(stellarNetwork),
	label: stellarNetwork.toLowerCase(),
	passphrase: networkPassphrase,
	rpcUrl: rpcUrl,
}
