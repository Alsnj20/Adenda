import type {
	AmendmentMeta,
	DisputeLog,
	NodeMeta,
	ProjectBundle,
	ProjectMeta,
} from "./db"

export interface OnChainNodeSnapshot {
	id: number | string
	payee?: string
	amount?: number | string
	funded_amount?: number | string
	deadline?: number | string
	status?: string
	blocked?: boolean
}

export interface OnChainDashboardSnapshot {
	project_id?: number | string
	version?: number | string
	budget?: number | string
	funded?: number | string
	coverage_bps?: number
	at_risk?: number
	vault_balance?: number | string
	unallocated_vault?: number | string
	nodes?: OnChainNodeSnapshot[]
}

export interface OnChainProjectSnapshot {
	id?: number | string
	admin?: string
	funder?: string
	arbiter?: string | null
	version?: number | string
	node_count?: number | string
	amendment_count?: number | string
	cancelled?: boolean
}

export interface OnChainAmendmentSnapshot {
	id: number | string
	required_funding?: number | string
	funded_so_far?: number | string
	executed?: boolean
	signatures?: string[]
	required_signers?: string[]
}

export interface FinancialSummaryInput {
	version?: number
	budgetUsdc?: number
	fundedUsdc?: number
	coveragePct?: number
	vaultBalanceUsdc?: number
	muxedW?: string
	contractId?: string
	network?: string
}

export interface PdfReportInput {
	pid: number
	bundle: ProjectBundle
	financial?: FinancialSummaryInput
	dashboard?: OnChainDashboardSnapshot
	projectSnapshot?: OnChainProjectSnapshot
	amendmentSnapshots?: OnChainAmendmentSnapshot[]
	muxedW?: string
	contractId?: string
	network?: string
	generatedAt?: string
}

const PAGE_WIDTH = 595.28 // A4 width in pt
const PAGE_HEIGHT = 841.89 // A4 height in pt
const MARGIN_X = 42
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2
const FOOTER_Y = 38
const MIN_CONTENT_Y = 66

const CP1252_MAP: Record<number, number> = {
	0x20ac: 0x80, // €
	0x201a: 0x82, // ‚
	0x0192: 0x83, // ƒ
	0x201e: 0x84, // „
	0x2026: 0x85, // …
	0x2020: 0x86, // †
	0x2021: 0x87, // ‡
	0x02c6: 0x88, // ˆ
	0x2030: 0x89, // ‰
	0x0160: 0x8a, // Š
	0x2039: 0x8b, // ‹
	0x0152: 0x8c, // Œ
	0x017d: 0x8e, // Ž
	0x2018: 0x91, // ‘
	0x2019: 0x92, // ’
	0x201c: 0x93, // “
	0x201d: 0x94, // ”
	0x2022: 0x95, // •
	0x2013: 0x96, // –
	0x2014: 0x97, // —
	0x02dc: 0x98, // ˜
	0x2122: 0x99, // ™
	0x0161: 0x9a, // š
	0x203a: 0x9b, // ›
	0x0153: 0x9c, // œ
	0x017e: 0x9e, // ž
	0x0178: 0x9f, // Ÿ
}

/**
 * Encodes a Unicode string into a WinAnsiEncoding (CP1252) single-byte PDF literal string.
 * Every returned character has charCode in 0..255 so byte length === string length.
 */
export function encodePdfText(input: string): string {
	let out = "("
	for (let i = 0; i < input.length; i++) {
		const code = input.charCodeAt(i)
		if (code === 0x2192) {
			out += "->"
			continue
		}
		if (code === 0x2190) {
			out += "<-"
			continue
		}
		if (code === 0x0a || code === 0x0d || code === 0x09) {
			out += " "
			continue
		}
		if (code === 0x28 || code === 0x29 || code === 0x5c) {
			out += "\\" + String.fromCharCode(code)
			continue
		}
		if (code >= 0x20 && code <= 0x7e) {
			out += String.fromCharCode(code)
			continue
		}
		if (code >= 0xa0 && code <= 0xff) {
			out += String.fromCharCode(code)
			continue
		}
		const mapped = CP1252_MAP[code]
		if (mapped !== undefined) {
			out += String.fromCharCode(mapped)
			continue
		}
		out += "?"
	}
	out += ")"
	return out
}

function binaryStringToBytes(str: string): Uint8Array {
	const bytes = new Uint8Array(str.length)
	for (let i = 0; i < str.length; i++) {
		bytes[i] = str.charCodeAt(i) & 0xff
	}
	return bytes
}

function estimateCharWidth(ch: string, fontSize: number, bold: boolean): number {
	const scale = bold ? 1.05 : 1.0
	if (ch === " ") return fontSize * 0.28 * scale
	if ("ilI1.,:;|!'`¡".includes(ch)) return fontSize * 0.28 * scale
	if ("fjrt()-[]".includes(ch)) return fontSize * 0.34 * scale
	if ("mwMW@%—".includes(ch)) return fontSize * 0.82 * scale
	if (ch >= "A" && ch <= "Z") return fontSize * 0.66 * scale
	return fontSize * 0.54 * scale
}

function measureTextWidth(text: string, fontSize: number, bold = false): number {
	let width = 0
	for (let i = 0; i < text.length; i++) {
		width += estimateCharWidth(text[i] ?? " ", fontSize, bold)
	}
	return width
}

function wrapText(
	text: string,
	maxWidth: number,
	fontSize: number,
	bold = false,
): string[] {
	const cleaned = text.replace(/\s+/g, " ").trim()
	if (!cleaned) return [""]

	const words = cleaned.split(" ")
	const lines: string[] = []
	let current = ""

	for (const word of words) {
		const candidate = current ? `${current} ${word}` : word
		if (measureTextWidth(candidate, fontSize, bold) <= maxWidth) {
			current = candidate
			continue
		}

		if (current) {
			lines.push(current)
			current = ""
		}

		if (measureTextWidth(word, fontSize, bold) <= maxWidth) {
			current = word
		} else {
			// Hard-break very long tokens (e.g., Stellar addresses or URLs)
			let chunk = ""
			for (let i = 0; i < word.length; i++) {
				const ch = word[i] ?? ""
				if (measureTextWidth(chunk + ch, fontSize, bold) > maxWidth && chunk) {
					lines.push(chunk)
					chunk = ch
				} else {
					chunk += ch
				}
			}
			current = chunk
		}
	}

	if (current) {
		lines.push(current)
	}
	return lines.length > 0 ? lines : [""]
}

function fmtNum(n: number): string {
	return n.toFixed(2)
}

function formatUsdc(amount: number | undefined): string {
	if (amount === undefined || !Number.isFinite(amount)) return "—"
	return `$${amount.toLocaleString("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	})} USDC`
}

function parseNumeric(val: unknown): number | undefined {
	if (typeof val === "number" && Number.isFinite(val)) return val
	if (typeof val === "string" && val.trim() !== "") {
		const parsed = Number(val)
		if (Number.isFinite(parsed)) return parsed
	}
	return undefined
}

function stroopsToUsdc(val: unknown): number | undefined {
	const raw = parseNumeric(val)
	if (raw === undefined) return undefined
	return raw / 1e7
}

function translateStatus(status?: string): string {
	switch (status) {
		case "Draft":
			return "Borrador"
		case "Funded":
			return "Fondeado"
		case "Approved":
			return "Aprobado"
		case "Released":
			return "Liberado"
		case "Cancelled":
			return "Cancelado"
		default:
			return status || "Registrado"
	}
}

function translateDisputeAction(action: DisputeLog["action"]): string {
	switch (action) {
		case "deliver":
			return "ENTREGA"
		case "dispute":
			return "DISPUTA"
		case "resolve":
			return "RESOLUCIÓN"
	}
}

function formatTimestamp(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toISOString().replace("T", " ").slice(0, 19) + " UTC"
}

class PdfDocBuilder {
	private pages: string[][] = []
	private currentOps: string[] = []
	public y: number = PAGE_HEIGHT - 40
	private contractId: string
	private network: string

	constructor(contractId: string, network: string) {
		this.contractId = contractId
		this.network = network
		this.startFirstPage()
	}

	private startFirstPage(): void {
		this.currentOps = []
		this.pages.push(this.currentOps)
		this.y = PAGE_HEIGHT - 36
	}

	public addPage(): void {
		this.currentOps = []
		this.pages.push(this.currentOps)
		this.y = PAGE_HEIGHT - 54
		// Subtle continuation header
		this.fillRect(0, PAGE_HEIGHT - 32, PAGE_WIDTH, 32, 0.059, 0.09, 0.165)
		this.fillRect(0, PAGE_HEIGHT - 35, PAGE_WIDTH, 3, 0.055, 0.647, 0.914)
		this.drawText(
			"ADENDA — Reporte de Proyecto (Continuación)",
			MARGIN_X,
			PAGE_HEIGHT - 21,
			10,
			true,
			[1, 1, 1],
		)
	}

	public ensureSpace(neededHeight: number): void {
		if (this.y - neededHeight < MIN_CONTENT_Y) {
			this.addPage()
		}
	}

	public fillRect(
		x: number,
		y: number,
		w: number,
		h: number,
		r: number,
		g: number,
		b: number,
	): void {
		this.currentOps.push(
			`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg ${fmtNum(x)} ${fmtNum(y)} ${fmtNum(w)} ${fmtNum(h)} re f`,
		)
	}

	public strokeRect(
		x: number,
		y: number,
		w: number,
		h: number,
		r: number,
		g: number,
		b: number,
		lineWidth = 0.6,
	): void {
		this.currentOps.push(
			`${lineWidth.toFixed(2)} w ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG ${fmtNum(x)} ${fmtNum(y)} ${fmtNum(w)} ${fmtNum(h)} re S`,
		)
	}

	public drawLine(
		x1: number,
		y1: number,
		x2: number,
		y2: number,
		r: number,
		g: number,
		b: number,
		lineWidth = 0.6,
	): void {
		this.currentOps.push(
			`${lineWidth.toFixed(2)} w ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG ${fmtNum(x1)} ${fmtNum(y1)} m ${fmtNum(x2)} ${fmtNum(y2)} l S`,
		)
	}

	public drawText(
		text: string,
		x: number,
		y: number,
		fontSize: number,
		bold = false,
		rgb: [number, number, number] = [0.09, 0.12, 0.18],
	): void {
		const font = bold ? "/F2" : "/F1"
		this.currentOps.push(
			`BT ${font} ${fontSize.toFixed(1)} Tf ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg 1 0 0 1 ${fmtNum(x)} ${fmtNum(y)} Tm ${encodePdfText(text)} Tj ET`,
		)
	}

	public drawSectionTitle(title: string): void {
		this.ensureSpace(28)
		this.y -= 8
		this.fillRect(MARGIN_X, this.y - 3, 4, 14, 0.055, 0.647, 0.914)
		this.drawText(title, MARGIN_X + 10, this.y, 11.5, true, [0.059, 0.09, 0.165])
		this.drawLine(
			MARGIN_X,
			this.y - 6,
			PAGE_WIDTH - MARGIN_X,
			this.y - 6,
			0.82,
			0.86,
			0.91,
			0.7,
		)
		this.y -= 18
	}

	public finalize(): Uint8Array {
		const totalPages = this.pages.length
		const explorerUrl = this.contractId
			? `stellar.expert/explorer/testnet/contract/${this.contractId}`
			: "stellar.expert/explorer/testnet"

		for (let i = 0; i < totalPages; i++) {
			const ops = this.pages[i]
			if (!ops) continue
			ops.push(
				`0.60 w 0.820 0.860 0.910 RG ${fmtNum(MARGIN_X)} ${fmtNum(FOOTER_Y + 12)} m ${fmtNum(PAGE_WIDTH - MARGIN_X)} ${fmtNum(FOOTER_Y + 12)} l S`,
			)
			ops.push(
				`BT /F1 8.0 Tf 0.380 0.440 0.520 rg 1 0 0 1 ${fmtNum(MARGIN_X)} ${fmtNum(FOOTER_Y)} Tm ${encodePdfText(`${explorerUrl}  |  Red: ${this.network}`)} Tj ET`,
			)
			const pageLabel = `Página ${i + 1} de ${totalPages}`
			const labelW = measureTextWidth(pageLabel, 8, false)
			ops.push(
				`BT /F1 8.0 Tf 0.380 0.440 0.520 rg 1 0 0 1 ${fmtNum(PAGE_WIDTH - MARGIN_X - labelW)} ${fmtNum(FOOTER_Y)} Tm ${encodePdfText(pageLabel)} Tj ET`,
			)
		}

		// Assemble PDF 1.4 objects
		// 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold
		// Then for each page i: pageObj = 5 + i*2, contentObj = 6 + i*2
		const pageObjIds: number[] = []
		const objects: string[] = []

		objects.push("<< /Type /Catalog /Pages 2 0 R >>")
		objects.push("") // placeholder for Pages dict (object 2)
		objects.push(
			"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
		)
		objects.push(
			"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
		)

		for (let i = 0; i < totalPages; i++) {
			const pageId = 5 + i * 2
			const contentId = 6 + i * 2
			pageObjIds.push(pageId)

			const stream = (this.pages[i] ?? []).join("\n") + "\n"
			objects.push(
				`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH.toFixed(2)} ${PAGE_HEIGHT.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`,
			)
			objects.push(
				`<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
			)
		}

		objects[1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${totalPages} >>`

		let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"
		const offsets: number[] = [0]

		for (let i = 0; i < objects.length; i++) {
			offsets.push(pdf.length)
			pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`
		}

		const xrefOffset = pdf.length
		pdf += `xref\n0 ${objects.length + 1}\n`
		pdf += "0000000000 65535 f \n"
		for (let i = 1; i <= objects.length; i++) {
			const off = offsets[i] ?? 0
			pdf += `${String(off).padStart(10, "0")} 00000 n \n`
		}

		pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
		return binaryStringToBytes(pdf)
	}
}

interface MergedNodeRow {
	nid: number
	title: string
	status: string
	amountUsdc?: number
	fundedUsdc?: number
	description: string
}

function mergeNodes(
	metaNodes: NodeMeta[],
	chainNodes?: OnChainNodeSnapshot[],
): MergedNodeRow[] {
	const metaById = new Map<number, NodeMeta>()
	for (const n of metaNodes) {
		metaById.set(n.nid, n)
	}

	const chainById = new Map<number, OnChainNodeSnapshot>()
	if (chainNodes) {
		for (const cn of chainNodes) {
			const id = Number(cn.id)
			if (Number.isFinite(id)) {
				chainById.set(id, cn)
			}
		}
	}

	const allIds = Array.from(new Set([...metaById.keys(), ...chainById.keys()])).sort(
		(a, b) => a - b,
	)

	return allIds.map((nid) => {
		const meta = metaById.get(nid)
		const chain = chainById.get(nid)
		return {
			nid,
			title: meta?.title || `Entregable #${nid}`,
			status: translateStatus(chain?.status),
			amountUsdc: chain ? stroopsToUsdc(chain.amount) : undefined,
			fundedUsdc: chain ? stroopsToUsdc(chain.funded_amount) : undefined,
			description: meta?.description || (chain?.payee ? `Payee: ${chain.payee}` : "—"),
		}
	})
}

function resolveFinancialSummary(input: PdfReportInput): {
	version?: number
	budgetUsdc?: number
	fundedUsdc?: number
	coveragePct?: number
	vaultBalanceUsdc?: number
	muxedW?: string
	contractId: string
	network: string
} {
	const d = input.dashboard
	const f = input.financial

	const version =
		f?.version ??
		parseNumeric(d?.version) ??
		parseNumeric(input.projectSnapshot?.version)
	const budgetUsdc = f?.budgetUsdc ?? (d ? stroopsToUsdc(d.budget) : undefined)
	const fundedUsdc = f?.fundedUsdc ?? (d ? stroopsToUsdc(d.funded) : undefined)
	const coveragePct =
		f?.coveragePct ??
		(d?.coverage_bps !== undefined ? Math.round(d.coverage_bps / 100) : undefined)
	const vaultBalanceUsdc =
		f?.vaultBalanceUsdc ?? (d ? stroopsToUsdc(d.vault_balance) : undefined)

	const contractId = input.contractId || f?.contractId || ""
	const muxedW = input.muxedW || f?.muxedW || ""
	const network = input.network || f?.network || "Testnet"

	return {
		version,
		budgetUsdc,
		fundedUsdc,
		coveragePct,
		vaultBalanceUsdc,
		muxedW,
		contractId,
		network,
	}
}

export function generateProjectReportPdf(input: PdfReportInput): Uint8Array {
	const fin = resolveFinancialSummary(input)
	const generatedAt = formatTimestamp(input.generatedAt ?? new Date().toISOString())
	const project: ProjectMeta | null = input.bundle.project

	const doc = new PdfDocBuilder(fin.contractId, fin.network)

	// 1. Header Band
	const headerH = 74
	doc.fillRect(0, PAGE_HEIGHT - headerH, PAGE_WIDTH, headerH, 0.059, 0.09, 0.165)
	doc.fillRect(0, PAGE_HEIGHT - headerH - 4, PAGE_WIDTH, 4, 0.055, 0.647, 0.914)

	doc.drawText(
		"ADENDA — Reporte de Proyecto (Stellar Bell Protocol 30)",
		MARGIN_X,
		PAGE_HEIGHT - 30,
		15,
		true,
		[1, 1, 1],
	)
	doc.drawText(
		`Generado: ${generatedAt}  |  Red: Stellar ${fin.network}`,
		MARGIN_X,
		PAGE_HEIGHT - 48,
		9,
		false,
		[0.78, 0.85, 0.94],
	)
	if (fin.contractId) {
		doc.drawText(
			`Contrato: ${fin.contractId}`,
			MARGIN_X,
			PAGE_HEIGHT - 62,
			8.5,
			false,
			[0.56, 0.78, 0.95],
		)
	}

	doc.y = PAGE_HEIGHT - headerH - 22

	// 2. Project Metadata Section
	doc.drawSectionTitle(`Resumen del Proyecto (#${input.pid})`)

	const projName = project?.name || `Proyecto #${input.pid}`
	const projClient = project?.client || "No especificado"
	const projDesc = project?.description || "Sin descripción registrada."

	doc.drawText(projName, MARGIN_X, doc.y, 13, true, [0.059, 0.09, 0.165])
	doc.y -= 16
	doc.drawText(`Cliente: ${projClient}`, MARGIN_X, doc.y, 9.5, true, [0.24, 0.32, 0.43])
	doc.y -= 14

	const descLines = wrapText(projDesc, CONTENT_WIDTH, 9.5, false)
	for (const line of descLines) {
		doc.ensureSpace(14)
		doc.drawText(line, MARGIN_X, doc.y, 9.5, false, [0.2, 0.25, 0.33])
		doc.y -= 13
	}
	doc.y -= 6

	// 3. On-chain Financial Summary (if any financial metric or Bell address is present)
	const hasFinancial =
		fin.version !== undefined ||
		fin.budgetUsdc !== undefined ||
		fin.fundedUsdc !== undefined ||
		fin.coveragePct !== undefined ||
		fin.vaultBalanceUsdc !== undefined ||
		Boolean(fin.muxedW)

	if (hasFinancial) {
		doc.drawSectionTitle("Resumen Financiero On-Chain")
		doc.ensureSpace(64)

		const kpis: Array<{ label: string; value: string }> = [
			{
				label: "Versión",
				value: fin.version !== undefined ? `v${fin.version}` : "v1",
			},
			{
				label: "Presupuesto Total",
				value: formatUsdc(fin.budgetUsdc),
			},
			{
				label: "Fondeado",
				value: formatUsdc(fin.fundedUsdc),
			},
			{
				label: "Cobertura",
				value: fin.coveragePct !== undefined ? `${fin.coveragePct}%` : "—",
			},
		]

		const gap = 8
		const boxW = (CONTENT_WIDTH - gap * 3) / 4
		const boxH = 42
		const boxTop = doc.y

		for (let i = 0; i < kpis.length; i++) {
			const kpi = kpis[i]
			if (!kpi) continue
			const x = MARGIN_X + i * (boxW + gap)
			doc.fillRect(x, boxTop - boxH, boxW, boxH, 0.96, 0.975, 0.99)
			doc.strokeRect(x, boxTop - boxH, boxW, boxH, 0.82, 0.87, 0.93, 0.7)
			doc.drawText(kpi.label, x + 8, boxTop - 15, 8, false, [0.38, 0.45, 0.55])
			doc.drawText(kpi.value, x + 8, boxTop - 31, 10.5, true, [0.059, 0.09, 0.165])
		}

		doc.y = boxTop - boxH - 12

		if (fin.vaultBalanceUsdc !== undefined) {
			doc.ensureSpace(16)
			doc.drawText(
				`Saldo en Bóveda: ${formatUsdc(fin.vaultBalanceUsdc)}`,
				MARGIN_X,
				doc.y,
				9,
				true,
				[0.12, 0.25, 0.42],
			)
			doc.y -= 14
		}

		if (fin.muxedW) {
			doc.ensureSpace(24)
			const muxedLines = wrapText(
				`Cuenta Multiplexada Bell W(${input.pid}, 0): ${fin.muxedW}`,
				CONTENT_WIDTH - 12,
				8.2,
				false,
			)
			const barH = muxedLines.length * 12 + 8
			doc.fillRect(MARGIN_X, doc.y - barH + 10, CONTENT_WIDTH, barH, 0.93, 0.97, 1.0)
			doc.strokeRect(MARGIN_X, doc.y - barH + 10, CONTENT_WIDTH, barH, 0.65, 0.83, 0.96, 0.6)
			for (const line of muxedLines) {
				doc.drawText(line, MARGIN_X + 6, doc.y, 8.2, false, [0.07, 0.24, 0.42])
				doc.y -= 12
			}
			doc.y -= 8
		}
	}

	// 4. Deliverables Table
	doc.drawSectionTitle("Entregables del Proyecto")
	const rows = mergeNodes(input.bundle.nodes, input.dashboard?.nodes)

	const cols = [
		{ label: "#", width: 24 },
		{ label: "Entregable", width: 102 },
		{ label: "Estado", width: 62 },
		{ label: "Monto", width: 76 },
		{ label: "Fondeado", width: 76 },
		{ label: "Descripción", width: CONTENT_WIDTH - (24 + 102 + 62 + 76 + 76) },
	]

	const drawTableHeader = () => {
		doc.ensureSpace(26)
		const headerRowH = 20
		doc.fillRect(
			MARGIN_X,
			doc.y - headerRowH + 6,
			CONTENT_WIDTH,
			headerRowH,
			0.09,
			0.15,
			0.25,
		)
		let cx = MARGIN_X
		for (const col of cols) {
			doc.drawText(col.label, cx + 4, doc.y - 8, 8.5, true, [1, 1, 1])
			cx += col.width
		}
		doc.y -= headerRowH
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
		drawTableHeader()
		for (let idx = 0; idx < rows.length; idx++) {
			const row = rows[idx]
			if (!row) continue
			const titleLines = wrapText(row.title, (cols[1]?.width ?? 100) - 8, 8.5, true)
			const descCellLines = wrapText(
				row.description,
				(cols[5]?.width ?? 160) - 8,
				8,
				false,
			)
			const lineCount = Math.max(titleLines.length, descCellLines.length, 1)
			const rowH = Math.max(20, lineCount * 11 + 8)

			if (doc.y - rowH < MIN_CONTENT_Y) {
				doc.addPage()
				drawTableHeader()
			}

			if (idx % 2 === 1) {
				doc.fillRect(MARGIN_X, doc.y - rowH + 6, CONTENT_WIDTH, rowH, 0.965, 0.975, 0.99)
			}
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
			doc.drawText(String(row.nid), cx + 4, doc.y - 7, 8.5, true, [0.15, 0.22, 0.32])
			cx += cols[0]?.width ?? 24

			for (let l = 0; l < titleLines.length; l++) {
				doc.drawText(
					titleLines[l] ?? "",
					cx + 4,
					doc.y - 7 - l * 11,
					8.5,
					true,
					[0.09, 0.13, 0.2],
				)
			}
			cx += cols[1]?.width ?? 102

			doc.drawText(row.status, cx + 4, doc.y - 7, 8, false, [0.12, 0.34, 0.52])
			cx += cols[2]?.width ?? 62

			doc.drawText(
				formatUsdc(row.amountUsdc),
				cx + 4,
				doc.y - 7,
				8,
				false,
				[0.12, 0.16, 0.22],
			)
			cx += cols[3]?.width ?? 76

			doc.drawText(
				formatUsdc(row.fundedUsdc),
				cx + 4,
				doc.y - 7,
				8,
				false,
				[0.12, 0.16, 0.22],
			)
			cx += cols[4]?.width ?? 76

			for (let l = 0; l < descCellLines.length; l++) {
				doc.drawText(
					descCellLines[l] ?? "",
					cx + 4,
					doc.y - 7 - l * 11,
					8,
					false,
					[0.28, 0.34, 0.42],
				)
			}

			doc.y -= rowH
		}
		doc.y -= 8
	}

	// 5. Amendments & Rationale Section
	doc.drawSectionTitle("Adendas y Justificación")
	const amendments: AmendmentMeta[] = input.bundle.amendments
	const chainAmendById = new Map<number, OnChainAmendmentSnapshot>()
	for (const ca of input.amendmentSnapshots ?? []) {
		const id = Number(ca.id)
		if (Number.isFinite(id)) chainAmendById.set(id, ca)
	}

	if (amendments.length === 0) {
		doc.drawText(
			"Sin adendas registradas para este proyecto.",
			MARGIN_X,
			doc.y,
			9,
			false,
			[0.42, 0.48, 0.56],
		)
		doc.y -= 16
	} else {
		for (const am of amendments) {
			const chainAm = chainAmendById.get(am.aid)
			const rationaleLines = wrapText(
				am.rationale || "Sin justificación detallada.",
				CONTENT_WIDTH - 16,
				8.5,
				false,
			)
			const statusSuffix = chainAm
				? chainAm.executed
					? " [Ejecutada On-Chain]"
					: " [Pendiente On-Chain]"
				: ""
			const cardH = 22 + rationaleLines.length * 11.5 + 10
			doc.ensureSpace(cardH + 6)

			doc.fillRect(MARGIN_X, doc.y - cardH + 10, CONTENT_WIDTH, cardH, 0.97, 0.98, 0.995)
			doc.strokeRect(MARGIN_X, doc.y - cardH + 10, CONTENT_WIDTH, cardH, 0.84, 0.88, 0.93, 0.6)

			doc.drawText(
				`${am.title}${statusSuffix}`,
				MARGIN_X + 8,
				doc.y - 4,
				9.5,
				true,
				[0.059, 0.09, 0.165],
			)
			doc.drawText(
				`Fecha: ${formatTimestamp(am.createdAt)}`,
				MARGIN_X + 8,
				doc.y - 16,
				7.8,
				false,
				[0.42, 0.48, 0.56],
			)

			let ly = doc.y - 29
			for (const line of rationaleLines) {
				doc.drawText(line, MARGIN_X + 8, ly, 8.5, false, [0.22, 0.28, 0.36])
				ly -= 11.5
			}
			doc.y -= cardH + 6
		}
	}

	// 6. Delivery / Dispute Log Section
	doc.drawSectionTitle("Bitácora de Entregas y Disputas")
	const disputes = input.bundle.disputes

	if (disputes.length === 0) {
		doc.drawText(
			"Sin eventos de entrega o disputa registrados.",
			MARGIN_X,
			doc.y,
			9,
			false,
			[0.42, 0.48, 0.56],
		)
		doc.y -= 16
	} else {
		for (const item of disputes) {
			const noteLines = wrapText(item.note, CONTENT_WIDTH - 16, 8.5, false)
			const evidenceLines = item.evidenceUri
				? wrapText(`Evidencia: ${item.evidenceUri}`, CONTENT_WIDTH - 16, 7.8, false)
				: []
			const blockH =
				20 + noteLines.length * 11 + evidenceLines.length * 10.5 + 8
			doc.ensureSpace(blockH + 6)

			const badgeColor: [number, number, number] =
				item.action === "dispute"
					? [0.76, 0.15, 0.15]
					: item.action === "resolve"
						? [0.06, 0.48, 0.28]
						: [0.05, 0.42, 0.68]

			doc.fillRect(MARGIN_X, doc.y - blockH + 10, 3.5, blockH, ...badgeColor)
			doc.fillRect(
				MARGIN_X + 3.5,
				doc.y - blockH + 10,
				CONTENT_WIDTH - 3.5,
				blockH,
				0.98,
				0.985,
				0.995,
			)

			const headerLine = `[${translateDisputeAction(item.action)}] Entregable #${item.nid}  |  Actor: ${item.actor}  |  ${formatTimestamp(item.createdAt)}`
			doc.drawText(headerLine, MARGIN_X + 10, doc.y - 3, 8.2, true, badgeColor)

			let ly = doc.y - 16
			for (const line of noteLines) {
				doc.drawText(line, MARGIN_X + 10, ly, 8.5, false, [0.16, 0.22, 0.3])
				ly -= 11
			}
			for (const line of evidenceLines) {
				doc.drawText(line, MARGIN_X + 10, ly, 7.8, false, [0.32, 0.42, 0.55])
				ly -= 10.5
			}
			doc.y -= blockH + 6
		}
	}

	return doc.finalize()
}
