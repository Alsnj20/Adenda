export function getApiBaseUrl(): string {
	const env = (import.meta.env ?? {}) as Record<string, string | undefined>
	const raw = env.PUBLIC_API_URL?.trim() || ""
	return raw.replace(/\/+$/, "")
}

/**
 * Recursively convert `bigint` values to JSON-safe strings so `JSON.stringify`
 * succeeds cleanly for Soroban dashboard/project/amendment snapshots.
 */
export function serializeForJson(value: unknown): unknown {
	if (typeof value === "bigint") {
		return value.toString()
	}
	if (Array.isArray(value)) {
		return value.map(serializeForJson)
	}
	if (value && typeof value === "object") {
		const out: Record<string, unknown> = {}
		for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
			if (v !== undefined) {
				out[k] = serializeForJson(v)
			}
		}
		return out
	}
	return value
}
