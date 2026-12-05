import type { z } from "zod"
import type {
	bellPushDepositSchema,
	buildBellPushTransferParamsSchema,
	fetchBellPushDepositsParamsSchema,
	muxIdPartsSchema,
} from "./schemas"

export type MuxIdParts = z.infer<typeof muxIdPartsSchema>
export type BellPushDeposit = z.infer<typeof bellPushDepositSchema>
export type BuildBellPushTransferParams = z.infer<
	typeof buildBellPushTransferParamsSchema
>
export type FetchBellPushDepositsParams = z.infer<
	typeof fetchBellPushDepositsParamsSchema
>
