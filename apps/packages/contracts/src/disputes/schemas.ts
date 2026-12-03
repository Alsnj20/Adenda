import { z } from "zod"
import { DISPUTE_ACTIONS } from "./constants"

export const disputeActionSchema = z.enum(DISPUTE_ACTIONS, {
	error: "La acción debe ser deliver, dispute o resolve.",
})

export const disputeLogSchema = z.object({
	id: z.number({ error: "El id debe ser un número entero." }).int({
		error: "El id debe ser un número entero.",
	}),
	pid: z.number({ error: "El pid debe ser un número entero." }).int({
		error: "El pid debe ser un número entero.",
	}),
	nid: z.number({ error: "El nid debe ser un número entero." }).int({
		error: "El nid debe ser un número entero.",
	}),
	actor: z.string({ error: "El actor debe ser una dirección Stellar." }),
	action: disputeActionSchema,
	note: z.string({ error: "La nota debe ser un texto." }),
	evidenceUri: z.string({ error: "La evidencia debe ser un texto." }),
	evidenceHash: z.string({ error: "El hash de evidencia debe ser un texto." }),
	createdAt: z.string({ error: "createdAt debe ser un texto de fecha ISO." }),
})

export const disputeLogCreateSchema = disputeLogSchema.omit({
	id: true,
	createdAt: true,
})

export const disputeLogUpdateSchema = disputeLogSchema.partial()
