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

export function sha256Hex(value: unknown): string {
	const payload = typeof value === "string" ? value : canonicalJson(value)
	const hasher = new Bun.CryptoHasher("sha256")
	hasher.update(payload)
	return hasher.digest("hex")
}
