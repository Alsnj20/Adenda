import type { SQL } from "bun"
import { jsonResponse, parseOptionalNumber, pdfResponse, readJsonBody } from "./http"
import { generateProjectReportPdf } from "./pdf-report"
import { getBundle } from "./repo-projects"
import { fetchOnChainSnapshot } from "./rpc"
import type {
	FinancialSummaryInput,
	OnChainAmendmentSnapshot,
	OnChainDashboardSnapshot,
	OnChainProjectSnapshot,
} from "./types"

export async function handleReportPdf(
	sql: SQL,
	req: Request,
	url: URL,
	pid: number,
): Promise<Response> {
	const bundle = await getBundle(sql, pid)
	const financial: FinancialSummaryInput = {
		version: parseOptionalNumber(url.searchParams.get("version")),
		budgetUsdc: parseOptionalNumber(url.searchParams.get("budget")),
		fundedUsdc: parseOptionalNumber(url.searchParams.get("funded")),
		coveragePct: parseOptionalNumber(url.searchParams.get("coverage")),
		vaultBalanceUsdc: parseOptionalNumber(url.searchParams.get("vaultBalance")),
		contractId: url.searchParams.get("contractId") || undefined,
		muxedW: url.searchParams.get("muxedW") || undefined,
		network: url.searchParams.get("network") || "Testnet",
	}

	let dashboard: OnChainDashboardSnapshot | undefined
	let projectSnapshot: OnChainProjectSnapshot | undefined
	let amendmentSnapshots: OnChainAmendmentSnapshot[] | undefined
	let muxedW = financial.muxedW
	let contractId = financial.contractId

	if (req.method === "POST") {
		const parsed = await readJsonBody<{
			dashboard?: OnChainDashboardSnapshot
			project?: OnChainProjectSnapshot
			amendments?: OnChainAmendmentSnapshot[]
			muxedW?: string
			contractId?: string
		}>(req, true)
		if (!parsed.ok) return jsonResponse(req, { error: parsed.error }, 400)
		dashboard = parsed.data.dashboard
		projectSnapshot = parsed.data.project
		amendmentSnapshots = parsed.data.amendments
		if (typeof parsed.data.muxedW === "string" && parsed.data.muxedW) muxedW = parsed.data.muxedW
		if (typeof parsed.data.contractId === "string" && parsed.data.contractId) contractId = parsed.data.contractId
	}

	const onChain = await fetchOnChainSnapshot(pid, contractId)
	const pdfBytes = generateProjectReportPdf({
		pid,
		bundle,
		financial,
		onChain,
		dashboard,
		projectSnapshot,
		amendmentSnapshots,
		muxedW,
		contractId,
		network: financial.network,
	})
	return pdfResponse(req, pid, pdfBytes)
}
