import { bellConfig, indexBellOnce } from "../bell-indexer"
import { createPgPool } from "../db"

const rawInterval = Number(process.env.BELL_POLL_INTERVAL_MS?.trim())
const pollIntervalMs =
	Number.isSafeInteger(rawInterval) && rawInterval > 0 ? rawInterval : 5_000

async function main(): Promise<void> {
	const stop = Promise.withResolvers<void>()
	let stopped = false
	let timer: ReturnType<typeof setTimeout> | undefined
	const shutdown = (signal: string) => {
		if (stopped) return
		stopped = true
		clearTimeout(timer)
		console.log(`[bell-worker] received ${signal}, shutting down`)
		stop.resolve()
	}
	process.on("SIGINT", () => shutdown("SIGINT"))
	process.on("SIGTERM", () => shutdown("SIGTERM"))

	const config = bellConfig()
	if (!config) {
		console.log(
			"[bell-worker] Bell contract or token is not configured; idling until stopped",
		)
		await stop.promise
		return
	}

	const sql = createPgPool()
	console.log(
		`[bell-worker] indexing ${config.contractId} from ${config.startLedger || "latest Testnet ledger"} (interval=${pollIntervalMs}ms, batch=${config.batchLimit ?? 100})`,
	)
	try {
		while (!stopped) {
			try {
				await indexBellOnce(sql, config)
			} catch (error) {
				console.error("[bell-worker] poll failed:", error)
			}
			if (!stopped)
				await Promise.race([
					new Promise<void>((r) => {
						timer = setTimeout(r, pollIntervalMs)
					}),
					stop.promise,
				])
		}
	} finally {
		await sql.close()
	}
}

if (import.meta.main) await main()
