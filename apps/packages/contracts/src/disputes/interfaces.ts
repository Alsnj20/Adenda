import type { z } from "zod"
import type {
	disputeActionSchema,
	disputeLogCreateSchema,
	disputeLogSchema,
	disputeLogUpdateSchema,
} from "./schemas"

export type DisputeAction = z.infer<typeof disputeActionSchema>
export type DisputeLog = z.infer<typeof disputeLogSchema>
export type DisputeLogCreate = z.infer<typeof disputeLogCreateSchema>
export type DisputeLogUpdate = z.infer<typeof disputeLogUpdateSchema>
