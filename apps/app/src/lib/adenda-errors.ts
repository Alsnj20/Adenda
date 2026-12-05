// Single ownership for the contract error table and parsers lives in
// `@adenda/contracts/errors` (moved verbatim from here). Re-exported so
// existing imports keep working.

export type {
	AdendaErrorCode,
	AdendaErrorInfo,
} from "@adenda/contracts/errors"
export {
	ADENDA_ERROR_CODES,
	ADENDA_ERROR_MESSAGES,
	ADENDA_ERRORS,
	adendaError,
	getAdendaErrorInfo,
	parseAdendaError,
} from "@adenda/contracts/errors"
