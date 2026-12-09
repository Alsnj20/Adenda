import type {
	DisputeLog,
	NodeMeta,
	OnChainNodeSnapshot,
	PdfReportInput,
} from "../db/types"
import {
	CONTENT_WIDTH,
	MARGIN_X,
	MIN_CONTENT_Y,
	PAGE_HEIGHT,
	PAGE_WIDTH,
	PdfWriter,
	wrapText,
} from "./pdf-writer"

const num = (v: unknown): number | undefined =>
	typeof v === "number" && Number.isFinite(v)
		? v
		: typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))
			? Number(v)
			: undefined
const usdc = (v: number | undefined): string =>
	v === undefined || !Number.isFinite(v)
		? "—"
		: `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDC`
const stroops = (v: unknown): number | undefined => {
	const n = num(v)
	return n === undefined ? undefined : n / 1e7
}
const fmtTs = (iso: string): string => {
	const d = new Date(iso)
	return Number.isNaN(d.getTime())
		? iso
		: `${d.toISOString().replace("T", " ").slice(0, 19)} UTC`
}

const STATUS_ES: Record<string, string> = {
	Draft: "Borrador",
	Funded: "Fondeado",
	Delivered: "Entregado",
	Disputed: "En Disputa",
	Approved: "Aprobado",
	Released: "Liberado",
	Cancelled: "Cancelado",
}
const ACTION_ES: Record<DisputeLog["action"], string> = {
	deliver: "ENTREGA",
	dispute: "DISPUTA",
	resolve: "RESOLUCIÓN",
}

function mergeNodes(meta: NodeMeta[], chain?: OnChainNodeSnapshot[]) {
	const mMap = new Map(meta.map((n) => [n.nid, n]))
	const cMap = new Map(
		(chain ?? [])
			.filter((c) => Number.isFinite(Number(c.id)))
			.map((c) => [Number(c.id), c]),
	)
	const ids = Array.from(new Set([...mMap.keys(), ...cMap.keys()])).sort(
		(a, b) => a - b,
	)
	return ids.map((nid) => {
		const m = mMap.get(nid)
		const c = cMap.get(nid)
		return {
			nid,
			title: m?.title || `Entregable #${nid}`,
			status: (c?.status && STATUS_ES[c.status]) || c?.status || "Registrado",
			amount: c ? stroops(c.amount) : undefined,
			funded: c ? stroops(c.funded_amount) : undefined,
			desc: m?.description || (c?.payee ? `Payee: ${c.payee}` : "—"),
		}
	})
}

export function generateProjectReportPdf(input: PdfReportInput): Uint8Array {
	const rpcDash = input.onChain?.dashboard
	const dash = rpcDash ?? input.dashboard
	const projChain = input.onChain?.project ?? input.projectSnapshot
	const fin = input.financial
	const version =
		(rpcDash ? num(rpcDash.version) : undefined) ??
		fin?.version ??
		num(dash?.version) ??
		num(projChain?.version)
	const budgetUsdc =
		(rpcDash ? stroops(rpcDash.budget) : undefined) ??
		fin?.budgetUsdc ??
		(dash ? stroops(dash.budget) : undefined)
	const fundedUsdc =
		(rpcDash ? stroops(rpcDash.funded) : undefined) ??
		fin?.fundedUsdc ??
		(dash ? stroops(dash.funded) : undefined)
	const coveragePct =
		(rpcDash?.coverage_bps !== undefined
			? Math.round(rpcDash.coverage_bps / 100)
			: undefined) ??
		fin?.coveragePct ??
		(dash?.coverage_bps !== undefined
			? Math.round(dash.coverage_bps / 100)
			: undefined)
	const vaultUsdc =
		(rpcDash ? stroops(rpcDash.vault_balance) : undefined) ??
		fin?.vaultBalanceUsdc ??
		(dash ? stroops(dash.vault_balance) : undefined)
	const contractId =
		input.onChain?.contractId || input.contractId || fin?.contractId || ""
	const muxedW = input.muxedW || fin?.muxedW || ""
	const network = input.network || fin?.network || "Testnet"
	const doc = new PdfWriter(contractId, network)

	doc.fillRect(0, PAGE_HEIGHT - 74, PAGE_WIDTH, 74, 0.059, 0.09, 0.165)
	doc.fillRect(0, PAGE_HEIGHT - 78, PAGE_WIDTH, 4, 0.055, 0.647, 0.914)
	doc.drawText(
		"ADENDA — Reporte de Proyecto (Stellar Bell Protocol 30)",
		MARGIN_X,
		PAGE_HEIGHT - 30,
		15,
		true,
		[1, 1, 1],
	)
	doc.drawText(
		`Generado: ${fmtTs(input.generatedAt ?? new Date().toISOString())}  |  Red: Stellar ${network}`,
		MARGIN_X,
		PAGE_HEIGHT - 48,
		9,
		false,
		[0.78, 0.85, 0.94],
	)
	if (contractId)
		doc.drawText(
			`Contrato: ${contractId}`,
			MARGIN_X,
			PAGE_HEIGHT - 62,
			8.5,
			false,
			[0.56, 0.78, 0.95],
		)
	doc.y = PAGE_HEIGHT - 96

	const project = input.bundle.project
	doc.drawSectionTitle(`Resumen del Proyecto (#${input.pid})`)
	doc.drawText(
		project?.name || `Proyecto #${input.pid}`,
		MARGIN_X,
		doc.y,
		13,
		true,
		[0.059, 0.09, 0.165],
	)
	doc.y -= 16
	doc.drawText(
		`Cliente: ${project?.client || "No especificado"}`,
		MARGIN_X,
		doc.y,
		9.5,
		true,
		[0.24, 0.32, 0.43],
	)
	doc.y -= 14
	for (const line of wrapText(
		project?.description || "Sin descripción registrada.",
		CONTENT_WIDTH,
		9.5,
	)) {
		doc.ensureSpace(14)
		doc.drawText(line, MARGIN_X, doc.y, 9.5, false, [0.2, 0.25, 0.33])
		doc.y -= 13
	}
	const pgHash = project?.metaHash || ""
	const chainHash = projChain?.meta_hash
	const hashStatus =
		chainHash && pgHash
			? chainHash === pgHash
				? "VERIFICADO ON-CHAIN"
				: "DIVERGENTE ON-CHAIN"
			: input.onChain?.verified
				? "RPC VERIFICADO (SIN HASH ON-CHAIN)"
				: "SOLO POSTGRES"
	doc.ensureSpace(18)
	doc.drawText(
		`Integridad meta_hash (${hashStatus}): ${pgHash || "N/A"}`,
		MARGIN_X,
		doc.y - 2,
		8,
		true,
		chainHash && pgHash && chainHash !== pgHash
			? [0.75, 0.15, 0.15]
			: [0.07, 0.38, 0.28],
	)
	doc.y -= 18

	if (
		version !== undefined ||
		budgetUsdc !== undefined ||
		fundedUsdc !== undefined ||
		coveragePct !== undefined ||
		vaultUsdc !== undefined ||
		muxedW
	) {
		doc.drawSectionTitle(
			input.onChain?.verified
				? "Resumen Financiero (RPC Verificado)"
				: "Resumen Financiero On-Chain",
		)
		doc.ensureSpace(64)
		const kpis = [
			{ label: "Versión", value: version !== undefined ? `v${version}` : "v1" },
			{ label: "Presupuesto Total", value: usdc(budgetUsdc) },
			{ label: "Fondeado", value: usdc(fundedUsdc) },
			{
				label: "Cobertura",
				value: coveragePct !== undefined ? `${coveragePct}%` : "—",
			},
		]
		const boxW = (CONTENT_WIDTH - 24) / 4
		const top = doc.y
		kpis.forEach((k, i) => {
			const x = MARGIN_X + i * (boxW + 8)
			doc.fillRect(x, top - 42, boxW, 42, 0.96, 0.975, 0.99)
			doc.strokeRect(x, top - 42, boxW, 42, 0.82, 0.87, 0.93, 0.7)
			doc.drawText(k.label, x + 8, top - 15, 8, false, [0.38, 0.45, 0.55])
			doc.drawText(k.value, x + 8, top - 31, 10.5, true, [0.059, 0.09, 0.165])
		})
		doc.y = top - 54
		if (vaultUsdc !== undefined) {
			doc.drawText(
				`Saldo en Bóveda: ${usdc(vaultUsdc)}`,
				MARGIN_X,
				doc.y,
				9,
				true,
				[0.12, 0.25, 0.42],
			)
			doc.y -= 14
		}
		if (muxedW) {
			const lines = wrapText(
				`Cuenta Multiplexada Bell W(${input.pid}, 0): ${muxedW}`,
				CONTENT_WIDTH - 12,
				8.2,
			)
			const h = lines.length * 12 + 8
			doc.ensureSpace(h + 8)
			doc.fillRect(MARGIN_X, doc.y - h + 10, CONTENT_WIDTH, h, 0.93, 0.97, 1.0)
			doc.strokeRect(
				MARGIN_X,
				doc.y - h + 10,
				CONTENT_WIDTH,
				h,
				0.65,
				0.83,
				0.96,
				0.6,
			)
			for (const l of lines) {
				doc.drawText(l, MARGIN_X + 6, doc.y, 8.2, false, [0.07, 0.24, 0.42])
				doc.y -= 12
			}
			doc.y -= 8
		}
	}

	doc.drawSectionTitle("Entregables del Proyecto")
	const rows = mergeNodes(input.bundle.nodes, dash?.nodes)
	const cols = [
		{ label: "#", w: 24 },
		{ label: "Entregable", w: 102 },
		{ label: "Estado", w: 62 },
		{ label: "Monto", w: 76 },
		{ label: "Fondeado", w: 76 },
		{ label: "Descripción", w: CONTENT_WIDTH - 340 },
	]
	const drawHeader = () => {
		doc.ensureSpace(26)
		doc.fillRect(MARGIN_X, doc.y - 14, CONTENT_WIDTH, 20, 0.09, 0.15, 0.25)
		let cx = MARGIN_X
		for (const c of cols) {
			doc.drawText(c.label, cx + 4, doc.y - 8, 8.5, true, [1, 1, 1])
			cx += c.w
		}
		doc.y -= 20
	}
	if (rows.length === 0) {
		doc.drawText(
			"No hay entregables registrados para este proyecto.",
			MARGIN_X,
			doc.y,
			9,
			false,
			[0.42, 0.48, 0.56],
		)
		doc.y -= 16
	} else {
		drawHeader()
		rows.forEach((row, idx) => {
			const tLines = wrapText(row.title, 94, 8.5, true)
			const dLines = wrapText(row.desc, CONTENT_WIDTH - 348, 8)
			const rowH = Math.max(20, Math.max(tLines.length, dLines.length) * 11 + 8)
			if (doc.y - rowH < MIN_CONTENT_Y) {
				doc.addPage()
				drawHeader()
			}
			if (idx % 2 === 1)
				doc.fillRect(
					MARGIN_X,
					doc.y - rowH + 6,
					CONTENT_WIDTH,
					rowH,
					0.965,
					0.975,
					0.99,
				)
			doc.drawLine(
				MARGIN_X,
				doc.y - rowH + 6,
				PAGE_WIDTH - MARGIN_X,
				doc.y - rowH + 6,
				0.88,
				0.91,
				0.94,
				0.5,
			)
			let cx = MARGIN_X
			doc.drawText(
				String(row.nid),
				cx + 4,
				doc.y - 7,
				8.5,
				true,
				[0.15, 0.22, 0.32],
			)
			cx += 24
			tLines.forEach((l, i) => {
				doc.drawText(
					l,
					cx + 4,
					doc.y - 7 - i * 11,
					8.5,
					true,
					[0.09, 0.13, 0.2],
				)
			})
			cx += 102
			doc.drawText(row.status, cx + 4, doc.y - 7, 8, false, [0.15, 0.3, 0.45])
			cx += 62
			doc.drawText(
				usdc(row.amount),
				cx + 4,
				doc.y - 7,
				8,
				false,
				[0.09, 0.13, 0.2],
			)
			cx += 76
			doc.drawText(
				usdc(row.funded),
				cx + 4,
				doc.y - 7,
				8,
				false,
				[0.09, 0.13, 0.2],
			)
			cx += 76
			dLines.forEach((l, i) => {
				doc.drawText(
					l,
					cx + 4,
					doc.y - 7 - i * 11,
					8,
					false,
					[0.28, 0.34, 0.42],
				)
			})
			doc.y -= rowH
		})
		doc.y -= 8
	}

	doc.drawSectionTitle("Adendas y Cambios de Alcance")
	if (input.bundle.amendments.length === 0) {
		doc.drawText(
			"Sin adendas registradas.",
			MARGIN_X,
			doc.y,
			9,
			false,
			[0.42, 0.48, 0.56],
		)
		doc.y -= 16
	} else {
		for (const am of input.bundle.amendments) {
			const rLines = wrapText(
				am.rationale || "Sin justificación.",
				CONTENT_WIDTH - 12,
				8.5,
			)
			doc.ensureSpace(rLines.length * 11 + 26)
			doc.drawText(
				`#${am.aid} — ${am.title} (${fmtTs(am.createdAt)})`,
				MARGIN_X,
				doc.y,
				9.2,
				true,
				[0.09, 0.14, 0.24],
			)
			doc.y -= 13
			for (const l of rLines) {
				doc.drawText(l, MARGIN_X + 8, doc.y, 8.5, false, [0.25, 0.31, 0.4])
				doc.y -= 11
			}
			doc.y -= 6
		}
	}

	doc.drawSectionTitle("Registro de Entregas y Disputas")
	if (input.bundle.disputes.length === 0) {
		doc.drawText(
			"Sin eventos de entrega o disputa registrados.",
			MARGIN_X,
			doc.y,
			9,
			false,
			[0.42, 0.48, 0.56],
		)
	} else {
		for (const log of input.bundle.disputes) {
			const nLines = wrapText(log.note, CONTENT_WIDTH - 12, 8.5)
			doc.ensureSpace(nLines.length * 11 + 36)
			doc.drawText(
				`[${ACTION_ES[log.action]}] Nodo #${log.nid}  |  Actor: ${log.actor}  |  ${fmtTs(log.createdAt)}`,
				MARGIN_X,
				doc.y,
				8.5,
				true,
				[0.12, 0.2, 0.32],
			)
			doc.y -= 12
			for (const l of nLines) {
				doc.drawText(l, MARGIN_X + 8, doc.y, 8.5, false, [0.22, 0.28, 0.36])
				doc.y -= 11
			}
			if (log.evidenceUri) {
				doc.drawText(
					`Evidencia: ${log.evidenceUri}`,
					MARGIN_X + 8,
					doc.y,
					8,
					false,
					[0.05, 0.35, 0.55],
				)
				doc.y -= 11
			}
			doc.drawText(
				`Hash: ${log.evidenceHash}`,
				MARGIN_X + 8,
				doc.y,
				7.5,
				false,
				[0.42, 0.48, 0.56],
			)
			doc.y -= 13
		}
	}

	return doc.finalize()
}
