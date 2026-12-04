import {
	connectWallet as kitConnectWallet,
	disconnectWallet as kitDisconnectWallet,
	fetchBalances,
	getWalletNetwork,
	type MappedBalances,
	onWalletChange,
	signMessage as kitSignMessage,
	signTransaction as kitSignTransaction,
} from "@stellar-scaffold/app-lib"
import { Networks } from "@stellar-scaffold/app-lib/sdk"
import { createContext, useCallback, useEffect, useMemo, useState } from "react"
import { fetchUsdcBalance, getAdendaConfig } from "../lib/adenda-client"
import {
	type TestnetActor,
	createAndFundTestnetActor,
	getActiveActor,
	getTestnetActors,
	setActiveActorId,
	signSep53MessageWithSecret,
	signXdrWithSecret,
} from "../lib/testnet-signer"

export type WalletMode = "keyring" | "kit" | "none"

const WALLET_MODE_STORAGE_KEY = "adenda:wallet-mode:v1"

function readStoredMode(hasActors: boolean): WalletMode {
	try {
		const raw = globalThis.localStorage?.getItem(WALLET_MODE_STORAGE_KEY)
		if (raw === "keyring" && hasActors) return "keyring"
		if (raw === "kit") return "kit"
		if (raw === "none") return "none"
	} catch {
		// ignore storage errors
	}
	return hasActors ? "keyring" : "kit"
}

function writeStoredMode(mode: WalletMode): void {
	try {
		globalThis.localStorage?.setItem(WALLET_MODE_STORAGE_KEY, mode)
	} catch {
		// ignore storage errors
	}
}

function deepEqual<T>(a: T, b: T): boolean {
	if (a === b) return true
	const bothAreObjects =
		a && b && typeof a === "object" && typeof b === "object"
	return Boolean(
		bothAreObjects &&
			Object.keys(a).length === Object.keys(b).length &&
			Object.entries(a).every(([k, v]) => deepEqual(v, b[k as keyof T])),
	)
}

export interface WalletContextType {
	address?: string
	balances: MappedBalances
	usdcBalance: bigint | null
	isPending: boolean
	networkPassphrase?: string
	walletMode: WalletMode
	signTransaction: typeof kitSignTransaction
	signMessage: (
		message: string,
	) => Promise<{ signedMessage: string; signerAddress?: string }>
	connectRealWallet: () => Promise<void>
	disconnect: () => Promise<void>
	updateBalances: () => Promise<void>
	actors: TestnetActor[]
	activeActor: TestnetActor | null
	selectActor: (id: string) => void
	createTestnetActor: (
		label: string,
		roleHint?: string,
	) => Promise<TestnetActor>
	isTestnetKeyring: boolean
}

export const WalletContext = // @ts-ignore
	createContext<WalletContextType>({
		isPending: true,
		balances: {},
		usdcBalance: null,
		walletMode: "none",
		updateBalances: async () => {},
		signTransaction: kitSignTransaction,
		signMessage: async () => {
			throw new Error("WalletProvider not mounted")
		},
		connectRealWallet: async () => {},
		disconnect: async () => {},
		actors: [],
		activeActor: null,
		selectActor: () => {},
		createTestnetActor: async () => {
			throw new Error("WalletProvider not mounted")
		},
		isTestnetKeyring: false,
	})

export const demoMode =
	import.meta.env.DEV && import.meta.env.PUBLIC_ENABLE_DEMO_ACTORS === "true"

export const WalletProvider = ({ children }: { children: React.ReactNode }) => {
	const [actors, setActors] = useState<TestnetActor[]>(() =>
		demoMode ? getTestnetActors() : [],
	)
	const [activeActorId, setActiveActorIdState] = useState<string | null>(() =>
		demoMode ? (getActiveActor()?.id ?? null) : null,
	)
	const [walletMode, setWalletMode] = useState<WalletMode>(() =>
		readStoredMode(demoMode && getTestnetActors().length > 0),
	)

	const activeActor = useMemo(() => {
		if (walletMode !== "keyring" || actors.length === 0) return null
		if (activeActorId) {
			const found = actors.find((a) => a.id === activeActorId)
			if (found) return found
		}
		return actors.find((a) => a.id === "pm") ?? actors[0] ?? null
	}, [actors, activeActorId, walletMode])

	const isTestnetKeyring = walletMode === "keyring" && Boolean(activeActor)

	const [balances, setBalances] = useState<MappedBalances>({})
	const [usdcBalance, setUsdcBalance] = useState<bigint | null>(null)
	const [kitAddress, setKitAddress] = useState<string>()
	const [kitPassphrase, setKitPassphrase] = useState<string>()
	const [kitPending, setKitPending] = useState(walletMode === "kit")

	const cfg = getAdendaConfig()
	const address = isTestnetKeyring
		? activeActor?.publicKey
		: walletMode === "kit"
			? kitAddress
			: undefined
	const networkPassphrase = isTestnetKeyring
		? cfg.networkPassphrase
		: walletMode === "kit"
			? kitPassphrase
			: undefined
	const isPending = isTestnetKeyring
		? false
		: walletMode === "kit"
			? kitPending
			: false

	const selectActor = useCallback((id: string) => {
		setActiveActorId(id)
		setActiveActorIdState(id)
		setWalletMode("keyring")
		writeStoredMode("keyring")
	}, [])

	const createTestnetActor = useCallback(
		async (label: string, roleHint?: string): Promise<TestnetActor> => {
			if (!demoMode)
				throw new Error("Los actores de demostración están desactivados.")
			const created = await createAndFundTestnetActor(label, roleHint)
			setActors(getTestnetActors())
			setActiveActorIdState(created.id)
			setWalletMode("keyring")
			writeStoredMode("keyring")
			return created
		},
		[],
	)

	const connectRealWallet = useCallback(async () => {
		setWalletMode("kit")
		writeStoredMode("kit")
		await kitConnectWallet()
	}, [])

	const disconnect = useCallback(async () => {
		if (walletMode === "kit") {
			await kitDisconnectWallet().catch(() => {})
		}
		setWalletMode("none")
		writeStoredMode("none")
		setBalances({})
		setUsdcBalance(null)
	}, [walletMode])

	const updateBalances = useCallback(async () => {
		if (!address) {
			setBalances({})
			setUsdcBalance(null)
			return
		}
		try {
			const newBalances = await fetchBalances(address)
			setBalances((prev) =>
				deepEqual(newBalances, prev) ? prev : newBalances,
			)
		} catch {
			// ignore Horizon hiccups
		}
		if (cfg.usdcContractId) {
			try {
				const usdc = await fetchUsdcBalance(address)
				setUsdcBalance(usdc)
			} catch {
				setUsdcBalance(null)
			}
		} else {
			setUsdcBalance(null)
		}
	}, [address, cfg.usdcContractId])

	useEffect(() => {
		void updateBalances()
	}, [updateBalances, networkPassphrase])

	useEffect(() => {
		return onWalletChange((state) => {
			setKitAddress(state.address)
			setKitPassphrase(state.networkPassphrase)
			setKitPending(false)
			if (state.address && walletMode === "none") {
				setWalletMode("kit")
				writeStoredMode("kit")
			}
		})
	}, [walletMode])

	const signTransaction = useCallback<typeof kitSignTransaction>(
		async (xdrStr, opts) => {
			if (isTestnetKeyring && activeActor) {
				const passphrase =
					opts?.networkPassphrase || networkPassphrase || cfg.networkPassphrase
				const { signedTxXdr } = signXdrWithSecret(
					xdrStr,
					passphrase,
					activeActor.secret,
				)
				return {
					signedTxXdr,
					signerAddress: activeActor.publicKey,
				}
			}
			return kitSignTransaction(xdrStr, opts)
		},
		[isTestnetKeyring, activeActor, networkPassphrase, cfg.networkPassphrase],
	)

	const signMessage = useCallback(
		async (
			message: string,
		): Promise<{ signedMessage: string; signerAddress?: string }> => {
			if (isTestnetKeyring && activeActor) {
				return signSep53MessageWithSecret(message, activeActor.secret)
			}
			if (!address) {
				throw new Error("Conecta la wallet que quieres vincular.")
			}
			const network = await getWalletNetwork()
			if (network.supported && network.networkPassphrase !== Networks.TESTNET) {
				throw new Error("Selecciona Testnet en la wallet.")
			}
			return kitSignMessage(message, {
				address,
				networkPassphrase: Networks.TESTNET,
			})
		},
		[isTestnetKeyring, activeActor, address],
	)

	const contextValue = useMemo<WalletContextType>(
		() => ({
			address,
			networkPassphrase,
			balances,
			usdcBalance,
			updateBalances,
			isPending,
			walletMode,
			signTransaction,
			signMessage,
			connectRealWallet,
			disconnect,
			actors,
			activeActor,
			selectActor,
			createTestnetActor,
			isTestnetKeyring,
		}),
		[
			address,
			networkPassphrase,
			balances,
			usdcBalance,
			updateBalances,
			isPending,
			walletMode,
			signTransaction,
			signMessage,
			connectRealWallet,
			disconnect,
			actors,
			activeActor,
			selectActor,
			createTestnetActor,
			isTestnetKeyring,
		],
	)

	return <WalletContext value={contextValue}>{children}</WalletContext>
}
