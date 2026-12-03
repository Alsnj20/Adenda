import type { BellDepositStatus } from "./interfaces"

export const DEPOSIT_STATUS_LABELS: Record<BellDepositStatus, string> = {
	detected: "Detectado",
	claimed: "Reclamado",
	failed: "Fallido",
}
