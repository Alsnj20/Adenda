import type { SQL } from "bun"
import { jsonResponse, pdfResponse } from "./legacy-http"
import { generateProjectReportPdf } from "./services/pdf-report"
import { getBundle } from "./db/repo-projects"
import { fetchOnChainSnapshot } from "./services/chain"

export async function handleReportPdf(sql: SQL, req: Request, pid: number, contractId: string, metadataPid = pid) {
	const [bundle, onChain] = await Promise.all([getBundle(sql, metadataPid, pid), fetchOnChainSnapshot(pid, contractId)])
	if (!bundle.project) return jsonResponse(req, { error: "Project report unavailable" }, 404)
	if (!onChain?.project || !onChain.dashboard) return jsonResponse(req, { error: "Stellar state unavailable" }, 503)
	return pdfResponse(req, pid, generateProjectReportPdf({ pid, bundle, onChain, contractId, network: "Testnet" }))
}
