export const PAGE_WIDTH = 595.28
export const PAGE_HEIGHT = 841.89
export const MARGIN_X = 42
export const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2
export const MIN_CONTENT_Y = 66
const FOOTER_Y = 38

const CP1252: Record<number, number> = {
	8364: 0x80,
	8218: 0x82,
	402: 0x83,
	8222: 0x84,
	8230: 0x85,
	8224: 0x86,
	8225: 0x87,
	710: 0x88,
	8240: 0x89,
	352: 0x8a,
	8249: 0x8b,
	338: 0x8c,
	381: 0x8e,
	8216: 0x91,
	8217: 0x92,
	8220: 0x93,
	8221: 0x94,
	8226: 0x95,
	8211: 0x96,
	8212: 0x97,
	732: 0x98,
	8482: 0x99,
	353: 0x9a,
	8250: 0x9b,
	339: 0x9c,
	382: 0x9e,
	376: 0x9f,
}

export function encodePdfText(input: string): string {
	let out = "("
	for (let i = 0; i < input.length; i++) {
		const c = input.charCodeAt(i)
		if (c === 0x2192) out += "->"
		else if (c === 0x2190) out += "<-"
		else if (c === 0x0a || c === 0x0d || c === 0x09) out += " "
		else if (c === 0x28 || c === 0x29 || c === 0x5c)
			out += `\\${String.fromCharCode(c)}`
		else if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff))
			out += String.fromCharCode(c)
		else if (CP1252[c] !== undefined) out += String.fromCharCode(CP1252[c])
		else out += "?"
	}
	return `${out})`
}

export function measureTextWidth(
	text: string,
	size: number,
	bold = false,
): number {
	const scale = bold ? 1.05 : 1.0
	let w = 0
	for (let i = 0; i < text.length; i++) {
		const ch = text[i] ?? " "
		if (ch === " " || "ilI1.,:;|!'`¡".includes(ch)) w += size * 0.28 * scale
		else if ("fjrt()-[]".includes(ch)) w += size * 0.34 * scale
		else if ("mwMW@%—".includes(ch)) w += size * 0.82 * scale
		else if (ch >= "A" && ch <= "Z") w += size * 0.66 * scale
		else w += size * 0.54 * scale
	}
	return w
}

export function wrapText(
	text: string,
	maxW: number,
	size: number,
	bold = false,
): string[] {
	const cleaned = text.replace(/\s+/g, " ").trim()
	if (!cleaned) return [""]
	const lines: string[] = []
	let cur = ""
	for (const word of cleaned.split(" ")) {
		const next = cur ? `${cur} ${word}` : word
		if (measureTextWidth(next, size, bold) <= maxW) {
			cur = next
			continue
		}
		if (cur) lines.push(cur)
		if (measureTextWidth(word, size, bold) <= maxW) {
			cur = word
		} else {
			let chunk = ""
			for (const ch of word) {
				if (measureTextWidth(chunk + ch, size, bold) > maxW && chunk) {
					lines.push(chunk)
					chunk = ch
				} else chunk += ch
			}
			cur = chunk
		}
	}
	if (cur) lines.push(cur)
	return lines.length > 0 ? lines : [""]
}

const f2 = (n: number) => n.toFixed(2)
const f3 = (n: number) => n.toFixed(3)

export class PdfWriter {
	private pages: string[][] = [[]]
	public y = PAGE_HEIGHT - 36
	constructor(
		private contractId: string,
		private network: string,
	) {}
	private ops(): string[] {
		return this.pages[this.pages.length - 1] ?? []
	}
	public addPage(): void {
		this.pages.push([])
		this.y = PAGE_HEIGHT - 54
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
	public ensureSpace(h: number): void {
		if (this.y - h < MIN_CONTENT_Y) this.addPage()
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
		this.ops().push(
			`${f3(r)} ${f3(g)} ${f3(b)} rg ${f2(x)} ${f2(y)} ${f2(w)} ${f2(h)} re f`,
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
		lw = 0.6,
	): void {
		this.ops().push(
			`${f2(lw)} w ${f3(r)} ${f3(g)} ${f3(b)} RG ${f2(x)} ${f2(y)} ${f2(w)} ${f2(h)} re S`,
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
		lw = 0.6,
	): void {
		this.ops().push(
			`${f2(lw)} w ${f3(r)} ${f3(g)} ${f3(b)} RG ${f2(x1)} ${f2(y1)} m ${f2(x2)} ${f2(y2)} l S`,
		)
	}
	public drawText(
		text: string,
		x: number,
		y: number,
		size: number,
		bold = false,
		rgb: [number, number, number] = [0.09, 0.12, 0.18],
	): void {
		const font = bold ? "/F2" : "/F1"
		this.ops().push(
			`BT ${font} ${size.toFixed(1)} Tf ${f3(rgb[0])} ${f3(rgb[1])} ${f3(rgb[2])} rg 1 0 0 1 ${f2(x)} ${f2(y)} Tm ${encodePdfText(text)} Tj ET`,
		)
	}
	public drawSectionTitle(title: string): void {
		this.ensureSpace(28)
		this.y -= 8
		this.fillRect(MARGIN_X, this.y - 3, 4, 14, 0.055, 0.647, 0.914)
		this.drawText(
			title,
			MARGIN_X + 10,
			this.y,
			11.5,
			true,
			[0.059, 0.09, 0.165],
		)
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
		const total = this.pages.length
		const explorer = this.contractId
			? `stellar.expert/explorer/testnet/contract/${this.contractId}`
			: "stellar.expert/explorer/testnet"
		for (let i = 0; i < total; i++) {
			const ops = this.pages[i] ?? []
			ops.push(
				`0.60 w 0.820 0.860 0.910 RG ${f2(MARGIN_X)} ${f2(FOOTER_Y + 12)} m ${f2(PAGE_WIDTH - MARGIN_X)} ${f2(FOOTER_Y + 12)} l S`,
			)
			ops.push(
				`BT /F1 8.0 Tf 0.380 0.440 0.520 rg 1 0 0 1 ${f2(MARGIN_X)} ${f2(FOOTER_Y)} Tm ${encodePdfText(`${explorer}  |  Red: ${this.network}`)} Tj ET`,
			)
			const label = `Página ${i + 1} de ${total}`
			ops.push(
				`BT /F1 8.0 Tf 0.380 0.440 0.520 rg 1 0 0 1 ${f2(PAGE_WIDTH - MARGIN_X - measureTextWidth(label, 8))} ${f2(FOOTER_Y)} Tm ${encodePdfText(label)} Tj ET`,
			)
		}
		const objs: string[] = [
			"<< /Type /Catalog /Pages 2 0 R >>",
			"",
			"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
			"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
		]
		const pageIds: number[] = []
		for (let i = 0; i < total; i++) {
			const pId = 5 + i * 2
			pageIds.push(pId)
			const stream = `${(this.pages[i] ?? []).join("\n")}\n`
			objs.push(
				`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f2(PAGE_WIDTH)} ${f2(PAGE_HEIGHT)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pId + 1} 0 R >>`,
			)
			objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`)
		}
		objs[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${total} >>`
		let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"
		const offsets = [0]
		for (let i = 0; i < objs.length; i++) {
			offsets.push(pdf.length)
			pdf += `${i + 1} 0 obj\n${objs[i]}\nendobj\n`
		}
		const xrefOff = pdf.length
		pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
		for (let i = 1; i <= objs.length; i++)
			pdf += `${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`
		pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOff}\n%%EOF\n`
		const bytes = new Uint8Array(pdf.length)
		for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff
		return bytes
	}
}
