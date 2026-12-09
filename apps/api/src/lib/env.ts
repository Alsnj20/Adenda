import { z } from "zod"

export const DEFAULT_DATABASE_URL =
	"postgres://adenda:adenda@localhost:5439/adenda"
export const DEFAULT_PORT = 3001
export const DEFAULT_CORS_ORIGIN = "*"
export const DEFAULT_STELLAR_RPC_URL = "https://soroban-testnet.stellar.org"
export const DEFAULT_NETWORK_PASSPHRASE = "Test SDF Network ; September 2015"

const envSchema = z.object({
	DATABASE_URL: z.string().default(DEFAULT_DATABASE_URL),
	PORT: z.coerce.number().int().positive().default(DEFAULT_PORT),
	CORS_ORIGIN: z.string().default(DEFAULT_CORS_ORIGIN),
	STELLAR_RPC_URL: z.string().default(DEFAULT_STELLAR_RPC_URL),
	NETWORK_PASSPHRASE: z.string().default(DEFAULT_NETWORK_PASSPHRASE),
	ADENDA_CONTRACT_ID: z.string().default(""),
})

export type ApiEnv = z.infer<typeof envSchema>

/**
 * Single owner of `process.env` reads for the API. Every other module
 * must take its config from here (or as an explicit argument).
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): ApiEnv {
	return envSchema.parse({
		DATABASE_URL: source.DATABASE_URL || undefined,
		PORT: source.PORT || undefined,
		CORS_ORIGIN: source.CORS_ORIGIN || undefined,
		STELLAR_RPC_URL: source.STELLAR_RPC_URL || undefined,
		NETWORK_PASSPHRASE: source.NETWORK_PASSPHRASE || undefined,
		ADENDA_CONTRACT_ID: source.ADENDA_CONTRACT_ID || undefined,
	})
}
