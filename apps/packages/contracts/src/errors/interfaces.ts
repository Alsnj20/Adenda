import type { z } from "zod"
import type {
	adendaErrorCodeSchema,
	adendaErrorInfoSchema,
} from "./schemas"

export type AdendaErrorCode = z.infer<typeof adendaErrorCodeSchema>
export type AdendaErrorInfo = z.infer<typeof adendaErrorInfoSchema>
