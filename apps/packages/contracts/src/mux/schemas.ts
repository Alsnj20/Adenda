import { z } from "zod"
import { MAX_U32 } from "./constants"

const U32_OUT_OF_RANGE = "Debe ser un entero en [0, 2^32 - 1]."

export const pidSchema = z
	.bigint({ error: `El pid ${U32_OUT_OF_RANGE}` })
	.min(0n, { error: `El pid ${U32_OUT_OF_RANGE}` })
	.max(MAX_U32, { error: `El pid ${U32_OUT_OF_RANGE}` })

export const aidSchema = z
	.bigint({ error: `El aid ${U32_OUT_OF_RANGE}` })
	.min(0n, { error: `El aid ${U32_OUT_OF_RANGE}` })
	.max(MAX_U32, { error: `El aid ${U32_OUT_OF_RANGE}` })

export const muxIdPartsSchema = z.object({
	pid: pidSchema,
	aid: aidSchema,
})

export const bellPushDepositSchema = z.object({
	id: z.string({ error: "El id del depósito debe ser un texto." }),
	ledger: z.number({ error: "El ledger debe ser un número." }).int({
		error: "El ledger debe ser un número entero.",
	}),
	ledgerClosedAt: z.string({
		error: "El cierre del ledger debe ser un texto ISO.",
	}),
	txHash: z.string({ error: "El hash de transacción debe ser un texto." }),
	from: z.string({ error: "El remitente debe ser una dirección Stellar." }),
	amount: z.bigint({ error: "El monto debe ser un entero." }),
	muxId: z.bigint({ error: "El muxId debe ser un entero de 64 bits." }),
})

export const buildBellPushTransferParamsSchema = z.object({
	rpcUrl: z.string({ error: "La URL del RPC debe ser un texto." }),
	networkPassphrase: z.string({
		error: "La passphrase de red debe ser un texto.",
	}),
	usdcContractId: z.string({
		error: "El contrato USDC debe ser una dirección C….",
	}),
	fromAddress: z.string({
		error: "La cuenta origen debe ser una dirección Stellar.",
	}),
	muxedContractAddress: z.string({
		error: "La dirección destino debe ser una dirección W….",
	}),
	amount: z.bigint({ error: "El monto debe ser un entero positivo." }),
	allowHttp: z.boolean({ error: "allowHttp debe ser booleano." }).optional(),
})

export const fetchBellPushDepositsParamsSchema = z.object({
	rpcUrl: z.string({ error: "La URL del RPC debe ser un texto." }),
	usdcContractId: z.string({
		error: "El contrato USDC debe ser una dirección C….",
	}),
	adendaContractId: z.string({
		error: "El contrato Adenda debe ser una dirección C….",
	}),
	pid: pidSchema,
	aid: aidSchema,
	startLedger: z
		.number({ error: "El ledger inicial debe ser un número." })
		.int({ error: "El ledger inicial debe ser un número entero." })
		.optional(),
	allowHttp: z.boolean({ error: "allowHttp debe ser booleano." }).optional(),
})
