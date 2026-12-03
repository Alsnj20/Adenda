import type { BellPushDeposit } from "./interfaces"

export const BELL_PUSH_DEPOSIT_FIELD_LABELS: Record<
	keyof BellPushDeposit,
	string
> = {
	id: "ID del evento",
	ledger: "Ledger",
	ledgerClosedAt: "Cierre del ledger",
	txHash: "Hash de transacción",
	from: "Remitente",
	amount: "Monto",
	muxId: "ID muxed",
}
