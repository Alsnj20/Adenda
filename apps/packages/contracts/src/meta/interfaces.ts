import type { z } from "zod"
import type {
	amendmentHashInputSchema,
	amendmentSchema,
	amendmentUpdateSchema,
	nodeHashInputSchema,
	nodeSchema,
	nodeUpdateSchema,
	projectHashInputSchema,
	projectSchema,
	projectUpdateSchema,
} from "./schemas"

export type ProjectMeta = z.infer<typeof projectSchema>
export type ProjectUpdate = z.infer<typeof projectUpdateSchema>
export type ProjectHashInput = z.infer<typeof projectHashInputSchema>
export type NodeMeta = z.infer<typeof nodeSchema>
export type NodeUpdate = z.infer<typeof nodeUpdateSchema>
export type NodeHashInput = z.infer<typeof nodeHashInputSchema>
export type AmendmentMeta = z.infer<typeof amendmentSchema>
export type AmendmentUpdate = z.infer<typeof amendmentUpdateSchema>
export type AmendmentHashInput = z.infer<typeof amendmentHashInputSchema>
