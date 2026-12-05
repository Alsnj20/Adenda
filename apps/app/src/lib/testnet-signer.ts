import {
	Keypair,
	Networks,
	StrKey,
	TransactionBuilder,
	xdr,
} from "@stellar-scaffold/app-lib/sdk"

export interface TestnetActor {
	id: string
	label: string
	roleHint: string
	publicKey: string
	secret: string
}

export const TESTNET_ACTORS_STORAGE_KEY = "adenda:testnet-actors:v1"
export const ACTIVE_ACTOR_STORAGE_KEY = "adenda:active-actor-id:v1"

const memoryFallback = new Map<string, string>()

function getStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
	if (
		typeof globalThis !== "undefined" &&
		"localStorage" in globalThis &&
		globalThis.localStorage
	) {
		return globalThis.localStorage
	}
	return {
		getItem: (k) => memoryFallback.get(k) ?? null,
		setItem: (k, v) => {
			memoryFallback.set(k, v)
		},
		removeItem: (k) => {
			memoryFallback.delete(k)
		},
	}
}

function isValidActor(raw: unknown): raw is TestnetActor {
	if (!raw || typeof raw !== "object") return false
	const obj = raw as Record<string, unknown>
	return (
		typeof obj.id === "string" &&
		obj.id.length > 0 &&
		typeof obj.label === "string" &&
		typeof obj.publicKey === "string" &&
		obj.publicKey.startsWith("G") &&
		typeof obj.secret === "string" &&
		obj.secret.startsWith("S")
	)
}

function decodeBase64Utf8(b64: string): string {
	const bin = atob(b64)
	const bytes = new Uint8Array(bin.length)
	for (let i = 0; i < bin.length; i++) {
		bytes[i] = bin.charCodeAt(i)
	}
	return new TextDecoder().decode(bytes)
}

function readEnvActors(): TestnetActor[] {
	const env = (import.meta.env ?? {}) as Record<string, string | undefined>
	let raw = ""
	if (env.PUBLIC_TESTNET_ACTORS_B64) {
		try {
			raw = decodeBase64Utf8(env.PUBLIC_TESTNET_ACTORS_B64.trim())
		} catch {
			raw = ""
		}
	} else if (env.PUBLIC_TESTNET_ACTORS_JSON) {
		raw = env.PUBLIC_TESTNET_ACTORS_JSON
	}
	if (!raw) return []
	try {
		let parsed: unknown = JSON.parse(raw)
		if (typeof parsed === "string") {
			parsed = JSON.parse(parsed)
		}
		if (!Array.isArray(parsed)) return []
		return parsed.filter(isValidActor).map((a) => ({
			id: a.id,
			label: a.label,
			roleHint: typeof a.roleHint === "string" ? a.roleHint : "",
			publicKey: a.publicKey,
			secret: a.secret,
		}))
	} catch {
		return []
	}
}

function readLocalActors(): TestnetActor[] {
	try {
		const raw = getStorage().getItem(TESTNET_ACTORS_STORAGE_KEY)
		if (!raw) return []
		const parsed: unknown = JSON.parse(raw)
		if (!Array.isArray(parsed)) return []
		return parsed.filter(isValidActor)
	} catch {
		return []
	}
}

function writeLocalActors(actors: TestnetActor[]): void {
	getStorage().setItem(TESTNET_ACTORS_STORAGE_KEY, JSON.stringify(actors))
}

/**
 * Returns all Testnet actors from `PUBLIC_TESTNET_ACTORS_JSON` merged with
 * dynamically generated accounts stored in `localStorage`.
 */
export function getTestnetActors(): TestnetActor[] {
	const envActors = readEnvActors()
	const localActors = readLocalActors()
	const seenIds = new Set<string>()
	const merged: TestnetActor[] = []

	for (const actor of [...envActors, ...localActors]) {
		if (seenIds.has(actor.id)) continue
		seenIds.add(actor.id)
		merged.push(actor)
	}
	return merged
}

export function getActiveActorId(): string | null {
	return getStorage().getItem(ACTIVE_ACTOR_STORAGE_KEY)
}

export function setActiveActorId(id: string): void {
	getStorage().setItem(ACTIVE_ACTOR_STORAGE_KEY, id)
}

export function getActiveActor(): TestnetActor | null {
	const actors = getTestnetActors()
	if (actors.length === 0) return null

	const storedId = getActiveActorId()
	if (storedId) {
		const match = actors.find((a) => a.id === storedId)
		if (match) return match
	}

	const defaultPm = actors.find((a) => a.id === "pm")
	return defaultPm ?? actors[0] ?? null
}

export function findActorByPublicKey(publicKey: string): TestnetActor | null {
	return getTestnetActors().find((a) => a.publicKey === publicKey) ?? null
}

export function addCustomTestnetActor(actor: TestnetActor): TestnetActor[] {
	const existing = readLocalActors().filter((a) => a.id !== actor.id)
	const updated = [...existing, actor]
	writeLocalActors(updated)
	return getTestnetActors()
}

/**
 * Generates a fresh Stellar Testnet keypair, funds it via Friendbot, and stores
 * it in `localStorage` under `adenda:testnet-actors:v1`.
 */
export async function createAndFundTestnetActor(
	label: string,
	roleHint = "Cuenta Testnet",
): Promise<TestnetActor> {
	const kp = Keypair.random()
	const publicKey = kp.publicKey()
	const secret = kp.secret()

	const res = await fetch(
		`https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`,
	)
	if (!res.ok) {
		const body = await res.text().catch(() => "")
		throw new Error(
			`Friendbot falló al fondear ${publicKey.slice(0, 8)}… (${res.status}): ${body}`,
		)
	}

	const id = `custom-${Date.now().toString(36)}`
	const actor: TestnetActor = {
		id,
		label: label.trim() || `Cuenta ${publicKey.slice(0, 6)}`,
		roleHint,
		publicKey,
		secret,
	}
	addCustomTestnetActor(actor)
	setActiveActorId(actor.id)
	return actor
}

/**
 * Network passphrases the Testnet demo keyring may sign for. Anything else —
 * notably Mainnet — is refused at the sign entry points below, before any
 * key material is touched. The passphrase comes from the adenda-client
 * config (`PUBLIC_STELLAR_NETWORK_PASSPHRASE`): demo secrets must never sign
 * real funds.
 */
const ALLOWED_DEMO_NETWORKS: ReadonlySet<string> = new Set([
	Networks.TESTNET,
	Networks.STANDALONE,
])

/**
 * Throws (after a `console.warn`) unless `networkPassphrase` is Testnet or
 * local-standalone. Guards every demo sign entry point in this module.
 */
export function assertDemoNetworkAllowed(networkPassphrase: string): void {
	if (ALLOWED_DEMO_NETWORKS.has(networkPassphrase)) return
	const refusal =
		`Demo signer refused: network ${JSON.stringify(networkPassphrase)} ` +
		"is not Testnet or local-standalone. " +
		"Demo keys must never sign Mainnet transactions."
	// biome-ignore lint/suspicious/noConsole: mainnet refusal must be visible
	console.warn(`[adenda] ${refusal}`)
	throw new Error(refusal)
}

/**
 * Signs a Stellar transaction XDR synchronously using a Testnet secret key.
 */
export function signXdrWithSecret(
	xdrStr: string,
	networkPassphrase: string,
	secret: string,
): { signedTxXdr: string } {
	assertDemoNetworkAllowed(networkPassphrase)
	const kp = Keypair.fromSecret(secret)
	const tx = TransactionBuilder.fromXDR(xdrStr, networkPassphrase)
	tx.sign(kp)
	return { signedTxXdr: tx.toXDR() }
}

/**
 * Signs a Stellar transaction XDR with multiple secret keys (e.g. 2-of-2
 * `cancel_project` when both `admin` and `funder` are in the Testnet keyring).
 */
export function signXdrWithAdditionalSecrets(
	xdrStr: string,
	networkPassphrase: string,
	secrets: readonly string[],
): { signedTxXdr: string } {
	assertDemoNetworkAllowed(networkPassphrase)
	const tx = TransactionBuilder.fromXDR(xdrStr, networkPassphrase)
	for (const secret of secrets) {
		if (!secret) continue
		const kp = Keypair.fromSecret(secret)
		tx.sign(kp)
	}
	return { signedTxXdr: tx.toXDR() }
}

async function sha256Bytes(data: Uint8Array): Promise<Uint8Array> {
	const copy = new Uint8Array(data.byteLength)
	copy.set(data)
	const digest = await crypto.subtle.digest("SHA-256", copy.buffer)
	return new Uint8Array(digest)
}

/**
 * Authorizes any Soroban `sorobanCredentialsAddress` auth entries whose address
 * matches one of the provided Testnet secrets.
 */
export async function authorizeSorobanEntriesWithSecrets(
	entries: xdr.SorobanAuthorizationEntry[],
	secrets: readonly string[],
	validUntilLedgerSeq: number,
	networkPassphrase: string,
): Promise<xdr.SorobanAuthorizationEntry[]> {
	assertDemoNetworkAllowed(networkPassphrase)
	const keypairByPub = new Map<string, Keypair>()
	for (const secret of secrets) {
		if (!secret) continue
		const kp = Keypair.fromSecret(secret)
		keypairByPub.set(kp.publicKey(), kp)
	}

	if (keypairByPub.size === 0) return entries

	const networkId = await sha256Bytes(
		new TextEncoder().encode(networkPassphrase),
	)

	return Promise.all(
		entries.map(async (entry) => {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const anyEntry = entry as any
			const creds =
				typeof anyEntry.credentials === "function"
					? anyEntry.credentials()
					: anyEntry.credentials
			if (creds?.switch().name !== "sorobanCredentialsAddress") {
				return entry
			}
			const addrCreds = creds.address()
			const addrSc = addrCreds.address()
			if (addrSc?.switch().name !== "scAddressTypeAccount") {
				return entry
			}
			const pubKey = StrKey.encodeEd25519PublicKey(addrSc.accountId().ed25519())
			const matchingKp = keypairByPub.get(pubKey)
			if (!matchingKp) return entry

			addrCreds.signatureExpirationLedger(validUntilLedgerSeq)

			const preimage = xdr.HashIdPreimage.envelopeTypeSorobanAuthorization(
				new xdr.HashIdPreimageSorobanAuthorization({
					networkId,
					nonce: addrCreds.nonce(),
					signatureExpirationLedger: validUntilLedgerSeq,
					invocation:
						typeof anyEntry.rootInvocation === "function"
							? anyEntry.rootInvocation()
							: anyEntry.rootInvocation,
				}),
			)
			const payload = await sha256Bytes(new Uint8Array(preimage.toXDR()))
			const sig = matchingKp.sign(payload)

			addrCreds.signature(
				xdr.ScVal.scvVec([
					xdr.ScVal.scvMap([
						new xdr.ScMapEntry({
							key: xdr.ScVal.scvSymbol("public_key"),
							val: xdr.ScVal.scvBytes(matchingKp.rawPublicKey()),
						}),
						new xdr.ScMapEntry({
							key: xdr.ScVal.scvSymbol("signature"),
							val: xdr.ScVal.scvBytes(sig),
						}),
					]),
				]),
			)
			return entry
		}),
	)
}

/**
 * Returns the Stellar Expert Testnet transaction explorer URL.
 */
export function txExplorerUrl(hash: string): string {
	return `https://stellar.expert/explorer/testnet/tx/${hash}`
}
