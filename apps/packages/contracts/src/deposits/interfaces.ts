import type { z } from "zod"
import type {
	bellDepositSchema,
	bellDepositUpdateSchema,
	depositStatusSchema,
} from "./schemas"

export type BellDepositStatus = z.infer<typeof depositStatusSchema>
export type BellDeposit = z.infer<typeof bellDepositSchema>
export type BellDepositUpdate = z.infer<typeof bellDepositUpdateSchema>
