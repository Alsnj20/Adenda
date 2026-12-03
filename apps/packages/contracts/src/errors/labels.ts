import { ADENDA_ERROR_CODES } from "./constants"

export const ADENDA_ERROR_MESSAGES: Record<number, string> = Object.fromEntries(
	Object.entries(ADENDA_ERROR_CODES).map(([code, info]) => [
		Number(code),
		`${info.msg}. ${info.action}`,
	]),
)
