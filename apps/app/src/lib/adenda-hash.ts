function normalizeValue(value: unknown): unknown {
	if (value === null || typeof value !== "object") {
		return value
	}
	if (Array.isArray(value)) {
		return value.map((item) => normalizeValue(item))
	}
	const sorted: Record<string, unknown> = {}
	const keys = Object.keys(value as Record<string, unknown>).sort()
	for (const key of keys) {
		const entry = (value as Record<string, unknown>)[key]
		if (entry !== undefined) {
			sorted[key] = normalizeValue(entry)
		}
	}
	return sorted
}

export function canonicalJson(value: unknown): string {
	return JSON.stringify(normalizeValue(value))
}

export async function sha256Hex(value: unknown): Promise<string | null> {
	if (typeof crypto === "undefined" || !crypto.subtle) {
		return null
	}
	const payload = typeof value === "string" ? value : canonicalJson(value)
	const bytes = new TextEncoder().encode(payload)
	const digest = await crypto.subtle.digest("SHA-256", bytes)
	return Array.from(new Uint8Array(digest))
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("")
}
