import type { SQL } from "bun"
import type { Context } from "hono"
import { getBundle } from "../db/repo-projects"
import { fetchOnChainSnapshot } from "../services/chain"
import { generateProjectReportPdf } from "../services/pdf-report"

export async function handleReportPdf(
	sql: SQL,
	c: Context,
	pid: number,
	contractId: string,
	metadataPid = pid,
): Promise<Response> {
	const [bundle, onChain] = await Promise.all([
		getBundle(sql, metadataPid, pid),
		fetchOnChainSnapshot(pid, contractId),
	])
	if (!bundle.project)
		return c.json({ error: "Project report unavailable" }, 404)
	if (!onChain?.project || !onChain.dashboard) {
		return c.json({ error: "Stellar state unavailable" }, 503)
	}
	const bytes = generateProjectReportPdf({
		pid,
		bundle,
		onChain,
		contractId,
		network: "Testnet",
	})
	return new Response(bytes as BodyInit, {
		status: 200,
		headers: {
			"Content-Type": "application/pdf",
			"Content-Disposition": `attachment; filename="adenda-proyecto-${pid}.pdf"`,
			"Content-Length": String(bytes.byteLength),
		},
	})
}
