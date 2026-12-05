import {
	fetchBalances,
	signTransaction as kitSignTransaction,
	type MappedBalances,
	onWalletChange,
} from "@stellar-scaffold/app-lib"
import { createContext, useCallback, useEffect, useMemo, useState } from "react"
import { fetchUsdcBalance, getAdendaConfig } from "../lib/adenda-client"
import {
	createAndFundTestnetActor,
	getActiveActor,
	getTestnetActors,
	setActiveActorId,
	signXdrWithSecret,
	type TestnetActor,
} from "../lib/testnet-signer"

function deepEqual<T>(a: T, b: T): boolean {
	if (a === b) {
		return true
	}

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
	networkMismatch: boolean
	signTransaction: typeof kitSignTransaction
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
		updateBalances: async () => {},
		signTransaction: kitSignTransaction,
		actors: [],
		activeActor: null,
		selectActor: () => {},
		createTestnetActor: async () => {
			throw new Error("WalletProvider not mounted")
		},
		isTestnetKeyring: false,
		networkMismatch: false,
	})

export const WalletProvider = ({ children }: { children: React.ReactNode }) => {
	const [actors, setActors] = useState<TestnetActor[]>(() =>
		demoMode ? getTestnetActors() : [],
	)
	const [activeActorId, setActiveActorIdState] = useState<string | null>(() =>
		demoMode ? (getActiveActor()?.id ?? null) : null,
	)

	const isTestnetKeyring = actors.length > 0
	const activeActor = useMemo(() => {
		if (!isTestnetKeyring) return null
		if (activeActorId) {
			const found = actors.find((a) => a.id === activeActorId)
			if (found) return found
		}
		return actors.find((a) => a.id === "pm") ?? actors[0] ?? null
	}, [actors, activeActorId, isTestnetKeyring])

	const [balances, setBalances] = useState<MappedBalances>({})
	const [usdcBalance, setUsdcBalance] = useState<bigint | null>(null)
	const [kitAddress, setKitAddress] = useState<string>()
	const [kitPassphrase, setKitPassphrase] = useState<string>()
	const [kitPending, setKitPending] = useState(!isTestnetKeyring)

	const cfg = getAdendaConfig()
	const address = isTestnetKeyring ? activeActor?.publicKey : kitAddress
	const networkPassphrase = isTestnetKeyring
		? cfg.networkPassphrase
		: kitPassphrase
	const isPending = isTestnetKeyring ? false : kitPending
	const networkMismatch =
		!isTestnetKeyring &&
		!!kitPassphrase &&
		kitPassphrase !== cfg.networkPassphrase

	const selectActor = useCallback((id: string) => {
		setActiveActorId(id)
		setActiveActorIdState(id)
	}, [])

	const createTestnetActor = useCallback(
		async (label: string, roleHint?: string): Promise<TestnetActor> => {
			if (!demoMode)
				throw new Error("Los actores de demostración están desactivados.")
			const created = await createAndFundTestnetActor(label, roleHint)
			setActors(getTestnetActors())
			setActiveActorIdState(created.id)
			return created
		},
		[],
	)

	const updateBalances = useCallback(async () => {
		if (!address) {
			setBalances({})
			setUsdcBalance(null)
			return
		}

		// Fetch native XLM / classic balances
		try {
			const newBalances = await fetchBalances(address)
			setBalances((prev) => {
				if (deepEqual(newBalances, prev)) return prev
				return newBalances
			})
		} catch {
			// Ignore Horizon hiccups when polling balances
		}

		// Fetch live Soroban USDC SAC balance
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
	}, [updateBalances])

	// Use Varial and other Stellar Wallets Kit connectors when no Testnet keyring exists.
	useEffect(() => {
		if (isTestnetKeyring) {
			setKitPending(false)
			return
		}
		return onWalletChange((state) => {
			setKitAddress(state.address)
			setKitPassphrase(state.networkPassphrase)
			setKitPending(false)
			if (!state.address) {
				setBalances({})
				setUsdcBalance(null)
			}
		})
	}, [isTestnetKeyring])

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
			if (networkMismatch) {
				throw new Error(
					"Tu wallet está en Mainnet y Adenda usa Testnet. Cambia la red a Testnet dentro de tu extensión y reconecta.",
				)
			}
			return kitSignTransaction(xdrStr, opts)
		},
		[
			isTestnetKeyring,
			activeActor,
			networkPassphrase,
			cfg.networkPassphrase,
			networkMismatch,
		],
	)

	const contextValue = useMemo<WalletContextType>(
		() => ({
			address,
			networkPassphrase,
			balances,
			usdcBalance,
			updateBalances,
			isPending,
			networkMismatch,
			signTransaction,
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
			networkMismatch,
			signTransaction,
			actors,
			activeActor,
			selectActor,
			createTestnetActor,
			isTestnetKeyring,
		],
	)

	return <WalletContext value={contextValue}>{children}</WalletContext>
}

export const demoMode =
	import.meta.env.DEV && import.meta.env.PUBLIC_ENABLE_DEMO_ACTORS === "true"
