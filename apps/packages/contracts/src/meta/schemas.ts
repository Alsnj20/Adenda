import { z } from "zod"

const ISO_DATE = "Debe ser un texto de fecha ISO."

export const projectSchema = z.object({
	pid: z.number({ error: "El pid debe ser un número entero." }).int({
		error: "El pid debe ser un número entero.",
	}),
	name: z.string({ error: "El nombre debe ser un texto." }),
	client: z.string({ error: "El cliente debe ser un texto." }),
	description: z.string({ error: "La descripción debe ser un texto." }),
	metaHash: z.string({ error: "El metaHash debe ser un texto." }),
	createdAt: z.string({ error: `createdAt ${ISO_DATE}` }),
	updatedAt: z.string({ error: `updatedAt ${ISO_DATE}` }),
})

export const projectUpdateSchema = projectSchema.partial()

export const nodeSchema = z.object({
	pid: z.number({ error: "El pid debe ser un número entero." }).int({
		error: "El pid debe ser un número entero.",
	}),
	nid: z.number({ error: "El nid debe ser un número entero." }).int({
		error: "El nid debe ser un número entero.",
	}),
	title: z.string({ error: "El título debe ser un texto." }),
	description: z.string({ error: "La descripción debe ser un texto." }),
	evidenceURIs: z.array(
		z.string({ error: "Cada evidencia debe ser un texto." }),
		{
			error: "evidenceURIs debe ser una lista de textos.",
		},
	),
	metaHash: z.string({ error: "El metaHash debe ser un texto." }),
})

export const nodeUpdateSchema = nodeSchema.partial()

export const amendmentSchema = z.object({
	pid: z.number({ error: "El pid debe ser un número entero." }).int({
		error: "El pid debe ser un número entero.",
	}),
	aid: z.number({ error: "El aid debe ser un número entero." }).int({
		error: "El aid debe ser un número entero.",
	}),
	title: z.string({ error: "El título debe ser un texto." }),
	rationale: z.string({ error: "La justificación debe ser un texto." }),
	metaHash: z.string({ error: "El metaHash debe ser un texto." }),
	createdAt: z.string({ error: `createdAt ${ISO_DATE}` }),
})

export const amendmentUpdateSchema = amendmentSchema.partial()

/**
 * Canonical hash inputs: the exact field subset (in declaration order)
 * serialized as stable JSON before hashing with {@link ADENDA_META_HASH_ALGORITHM}.
 */
export const projectHashInputSchema = projectSchema.pick({
	pid: true,
	name: true,
	client: true,
	description: true,
})

export const nodeHashInputSchema = nodeSchema.pick({
	pid: true,
	nid: true,
	title: true,
	description: true,
	evidenceURIs: true,
})

export const amendmentHashInputSchema = amendmentSchema.pick({
	pid: true,
	aid: true,
	title: true,
	rationale: true,
})
