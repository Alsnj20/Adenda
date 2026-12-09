export const USDC_DECIMALS = 7
export const USDC_SCALE = 10_000_000n

const GROUP_FORMATTER = new Intl.NumberFormat("en-US", {
	useGrouping: true,
	maximumFractionDigits: 0,
})

const DATE_FORMATTER = new Intl.DateTimeFormat("es-ES", {
	day: "2-digit",
	month: "short",
	year: "numeric",
	timeZone: "UTC",
})

/**
 * Format a USDC amount in 7-decimal stroops (`i128` -> `bigint` or safe `number`)
 * into a human-readable USD string such as `$4,000.00` or `$4,000` (compact).
 */
export function formatUsdc(
	amount: bigint | number,
	opts?: { compact?: boolean },
): string {
	const value = typeof amount === "bigint" ? amount : BigInt(Math.trunc(amount))
	const negative = value < 0n
	const abs = negative ? -value : value

	const whole = abs / USDC_SCALE
	const rem = abs % USDC_SCALE
	const wholeStr = GROUP_FORMATTER.format(whole)
	const sign = negative ? "-" : ""

	if (opts?.compact && rem === 0n) {
		return `${sign}$${wholeStr}`
	}

	const rawFrac = rem.toString().padStart(USDC_DECIMALS, "0")
	const trimmed = rawFrac.replace(/0+$/, "")

	if (opts?.compact) {
		const frac = trimmed.length === 1 ? `${trimmed}0` : trimmed
		return frac.length > 0
			? `${sign}$${wholeStr}.${frac}`
			: `${sign}$${wholeStr}`
	}

	const frac = trimmed.length <= 2 ? rawFrac.slice(0, 2) : trimmed
	return `${sign}$${wholeStr}.${frac}`
}

/**
 * Strictly parse a human-entered USDC decimal string (e.g. `"4000"`, `"$4,000.50"`, `"0.0000001"`)
 * into 7-decimal stroops (`bigint`). Throws on negative, empty, or malformed input.
 */
export function parseUsdc(input: string): bigint {
	if (typeof input !== "string") {
		throw new Error("Invalid USDC amount: expected string")
	}

	const cleaned = input.trim().replace(/^\$/, "").replace(/,/g, "").trim()
	if (!cleaned) {
		throw new Error("Invalid USDC amount: empty input")
	}

	if (cleaned.startsWith("-")) {
		throw new Error("Invalid USDC amount: negative values are not allowed")
	}

	const match = /^(\d+)(?:\.(\d+))?$/.exec(cleaned)
	if (!match) {
		throw new Error(`Invalid USDC amount: "${input}"`)
	}

	const [, wholePart, fracPart = ""] = match
	if (fracPart.length > USDC_DECIMALS) {
		throw new Error(
			`Invalid USDC amount: at most ${USDC_DECIMALS} decimal places allowed`,
		)
	}

	const whole = BigInt(wholePart ?? "0") * USDC_SCALE
	const frac = BigInt(fracPart.padEnd(USDC_DECIMALS, "0"))
	return whole + frac
}

/**
 * Format basis points (`0..=10000`) into a percentage string (e.g. `8300 -> "83%"`).
 */
export function formatBps(bps: number): string {
	if (!Number.isFinite(bps)) {
		return "0%"
	}
	const clamped = Math.max(0, Math.min(10_000, bps))
	const pct = clamped / 100
	if (Number.isInteger(pct)) {
		return `${pct}%`
	}
	return `${Number(pct.toFixed(2))}%`
}

/**
 * Format a Unix timestamp (seconds) into a readable date with relative days.
 */
export function formatDeadline(
	unixSeconds: bigint | number,
	nowMs: number = Date.now(),
): string {
	const secs =
		typeof unixSeconds === "bigint" ? Number(unixSeconds) : unixSeconds
	if (!Number.isFinite(secs) || secs <= 0) {
		return "Sin fecha"
	}

	const targetMs = secs * 1000
	const dateLabel = DATE_FORMATTER.format(new Date(targetMs))
	const diffDays = Math.round((targetMs - nowMs) / 86_400_000)

	if (diffDays === 0) {
		return `${dateLabel} (hoy)`
	}
	if (diffDays > 0) {
		return `${dateLabel} (en ${diffDays}d)`
	}
	return `${dateLabel} (hace ${Math.abs(diffDays)}d)`
}

/**
 * Truncate a Stellar StrKey address (`G…`, `C…`, `W…`) to `XXXX…YYYY`.
 */
export function shortAddr(addr: string): string {
	if (!addr) return ""
	if (addr.length <= 10) return addr
	return `${addr.slice(0, 4)}…${addr.slice(-4)}`
}
