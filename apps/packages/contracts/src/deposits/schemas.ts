import { z } from "zod"
import { DEPOSIT_STATUSES } from "./constants"

export const depositStatusSchema = z.enum(DEPOSIT_STATUSES, {
	error: "El estado debe ser detected, claimed o failed.",
})

export const bellDepositSchema = z.object({
	txHash: z.string({ error: "El hash de transacción debe ser un texto." }),
	ledger: z.number({ error: "El ledger debe ser un número entero." }).int({
		error: "El ledger debe ser un número entero.",
	}),
	pid: z.number({ error: "El pid debe ser un número entero." }).int({
		error: "El pid debe ser un número entero.",
	}),
	aid: z.number({ error: "El aid debe ser un número entero." }).int({
		error: "El aid debe ser un número entero.",
	}),
	muxId: z.string({ error: "El muxId debe ser un texto." }),
	sender: z.string({ error: "El remitente debe ser una dirección Stellar." }),
	amountStroops: z.string({
		error: "El monto en stroops debe ser un texto numérico.",
	}),
	status: depositStatusSchema,
	detectedAt: z.string({
		error: "detectedAt debe ser un texto de fecha ISO.",
	}),
	claimedAt: z
		.string({ error: "claimedAt debe ser un texto de fecha ISO." })
		.nullable(),
})

export const bellDepositUpdateSchema = bellDepositSchema.partial()
