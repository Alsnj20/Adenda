import type { SQL } from "bun"
import { generateProjectReportPdf } from "../services/pdf-report"
import { getBundle } from "../db/repo-projects"
import { fetchOnChainSnapshot } from "../services/chain"
import type {
	FinancialSummaryInput,
	OnChainAmendmentSnapshot,
	OnChainDashboardSnapshot,
	OnChainProjectSnapshot,
} from "../db/types"

function corsHeaders(req: Request): Record<string, string> {
	const origin = req.headers.get("origin")
	const allowOrigin = origin === "http://localhost:5173" ? origin : "*"
	return {
		"Access-Control-Allow-Origin": allowOrigin,
		"Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
		"Access-Control-Allow-Headers": "Content-Type, Authorization",
	}
}

function jsonResponse(req: Request, body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			"Content-Type": "application/json; charset=utf-8",
			...corsHeaders(req),
		},
	})
}

function pdfResponse(
	req: Request,
	pid: number,
	pdfBytes: Uint8Array,
): Response {
	return new Response(pdfBytes.slice().buffer, {
		status: 200,
		headers: {
			"Content-Type": "application/pdf",
			"Content-Disposition": `attachment; filename="adenda-proyecto-${pid}.pdf"`,
			"Content-Length": String(pdfBytes.byteLength),
			...corsHeaders(req),
		},
	})
}

function parseOptionalNumber(raw: string | null): number | undefined {
	if (raw === null || raw.trim() === "") return undefined
	const n = Number(raw)
	return Number.isFinite(n) ? n : undefined
}

async function readJsonBody<T extends Record<string, unknown>>(
	req: Request,
	allowEmpty = false,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
	const text = await req.text()
	if (!text.trim()) {
		return allowEmpty
			? { ok: true, data: {} as T }
			: { ok: false, error: "Request body is required" }
	}
	try {
		const parsed = JSON.parse(text)
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			return { ok: false, error: "Expected JSON object body" }
		}
		return { ok: true, data: parsed as T }
	} catch {
		return { ok: false, error: "Malformed JSON body" }
	}
}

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
		if (typeof parsed.data.muxedW === "string" && parsed.data.muxedW)
			muxedW = parsed.data.muxedW
		if (typeof parsed.data.contractId === "string" && parsed.data.contractId)
			contractId = parsed.data.contractId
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
