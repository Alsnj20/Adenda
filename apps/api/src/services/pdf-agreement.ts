import { sha256Hex } from "../lib/hash"
import type { Role, Room, Scope } from "../routes/rooms-helpers"
import {
	CONTENT_WIDTH,
	MARGIN_X,
	PAGE_HEIGHT,
	PdfWriter,
	wrapText,
} from "./pdf-writer"

export const AGREEMENT_KIND = "acuerdo-fiduciario"
export const AGREEMENT_VERSION = 1

export interface AgreementMember {
	userId: string
	email: string
	role: Role
	wallets: string[]
	invitedAcceptedAt: string | null
}

export interface AgreementScopeRef {
	revision: number
	hash: string
	accepted: boolean
	scope: Scope
}

export interface AgreementDeliverable {
	title: string
	description: string
	payee: string
	amount: string
	deadline: string
	dependencies: string[]
}

export interface AgreementParty {
	userId: string
	email: string
	role: Role
	wallets: string[]
}

export interface AgreementPayload {
	kind: typeof AGREEMENT_KIND
	version: typeof AGREEMENT_VERSION
	projectId: string
	name: string
	status: string
	chainProjectId: string | null
	contractId: string | null
	chainNetwork: string
	scopeRevision: number
	scopeHash: string
	scopeAccepted: boolean
	description: string
	payoutMode: "ByDeliverable" | "AllOrNothing"
	admin: string
	funder: string
	arbiter?: string
	deliverables: AgreementDeliverable[]
	parties: AgreementParty[]
}

export interface AgreementAcceptance {
	userId: string
	email: string
	role: string
	wallet: string | null
	hash: string
	acceptedAt: string
}

const byParty = (a: AgreementParty, b: AgreementParty) =>
	a.role.localeCompare(b.role) || a.email.localeCompare(b.email)

export function buildAgreementPayload(input: {
	room: Room
	scope: AgreementScopeRef
	members: AgreementMember[]
}): AgreementPayload {
	const { scope } = input.scope
	return {
		kind: AGREEMENT_KIND,
		version: AGREEMENT_VERSION,
		projectId: input.room.project_id,
		name: input.room.name,
		status: input.room.status,
		chainProjectId: input.room.chain_project_id,
		contractId: input.room.contract_id,
		chainNetwork: input.room.chain_network || "testnet",
		scopeRevision: input.scope.revision,
		scopeHash: input.scope.hash,
		scopeAccepted: input.scope.accepted,
		description: scope.description,
		payoutMode: scope.payoutMode,
		admin: scope.admin,
		funder: scope.funder,
		...(scope.arbiter ? { arbiter: scope.arbiter } : {}),
		deliverables: scope.deliverables.map((node) => ({
			title: node.title,
			description: node.description,
			payee: node.payee,
			amount: node.amount,
			deadline: node.deadline,
			dependencies: [...node.dependencies],
		})),
		parties: input.members
			.filter(
				(m) =>
					m.role === "business" || m.role === "client" || m.role === "provider",
			)
			.map((m) => ({
				userId: m.userId,
				email: m.email,
				role: m.role,
				wallets: [...m.wallets].sort(),
			}))
			.sort(byParty),
	}
}

/**
 * Hash of the canonical agreement. Covers identity, scope reference,
 * deliverables/amounts and parties — never timestamps or acceptances, so
 * every party signs the same hash and a scope change produces a new one.
 */
export function agreementHash(payload: AgreementPayload): string {
	return sha256Hex({
		kind: payload.kind,
		version: payload.version,
		projectId: payload.projectId,
		name: payload.name,
		scopeRevision: payload.scopeRevision,
		scopeHash: payload.scopeHash,
		description: payload.description,
		payoutMode: payload.payoutMode,
		admin: payload.admin,
		funder: payload.funder,
		arbiter: payload.arbiter ?? null,
		deliverables: payload.deliverables,
		parties: payload.parties,
	})
}

export interface AgreementViewerSlice {
	payload: AgreementPayload
	acceptances: AgreementAcceptance[]
	otherAcceptanceCount: number
}

/** Business/client see the full agreement; providers only their own slice. */
export function filterAgreementForViewer(
	payload: AgreementPayload,
	acceptances: AgreementAcceptance[],
	role: Role | null,
	userId: string,
	wallets: string[],
): AgreementViewerSlice {
	if (role === "business" || role === "client") {
		return { payload, acceptances, otherAcceptanceCount: 0 }
	}
	const own = new Set(wallets)
	return {
		payload: {
			...payload,
			deliverables: payload.deliverables.filter((node) => own.has(node.payee)),
			parties: payload.parties.filter((party) => party.userId === userId),
		},
		acceptances: acceptances.filter((entry) => entry.userId === userId),
		otherAcceptanceCount: acceptances.filter((entry) => entry.userId !== userId)
			.length,
	}
}

export const ROLE_ES: Record<string, string> = {
	business: "Empresa",
	client: "Cliente",
	provider: "Proveedor",
	arbiter: "Arbitro",
}

export const AGREEMENT_TERMS_ES: { title: string; body: string }[] = [
	{
		title: "1. Partes y objeto",
		body: "La empresa ejecuta los servicios descritos en el alcance y el cliente aporta los fondos del proyecto. Cada entregable es verificable por separado y su aceptacion deja constancia firmada en este acuerdo.",
	},
	{
		title: "2. Alcance de referencia",
		body: "Solo es vinculante la revision del alcance indicada en este documento, identificada por su hash. Cualquier cambio de alcance genera una revision nueva con un hash nuevo que debe aceptarse de nuevo.",
	},
	{
		title: "3. Importes",
		body: "Los montos por entregable se expresan en USDC y el total del acuerdo es la suma de todos los entregables listados. Los montos provienen del alcance vigente del proyecto.",
	},
	{
		title: "4. Pago contra entrega",
		body: "Los fondos se liberan por entregable aceptado (pago contra entrega). No hay anticipos fuera de lo previsto en el contrato del proyecto ni pagos por conceptos ajenos a los entregables.",
	},
	{
		title: "5. Evidencia y disputas",
		body: "Toda entrega y toda disputa deben apoyarse en evidencia verificable. Si hay arbitro designado, su resolucion con evidencia cierra la disputa; sin arbitro, la disputa se resuelve por acuerdo de empresa y cliente.",
	},
	{
		title: "6. Aceptacion y firmas",
		body: "Cada parte acepta este acuerdo firmando su hash. La aceptacion registra usuario, wallet cuando corresponde y fecha, y queda listada como bloque de firma en este documento.",
	},
	{
		title: "7. Custodia del hash",
		body: "Este acuerdo y su hash se custodian fuera de cadena (off-chain) junto con las aceptaciones. El anclaje del hash en cadena (meta_hash) queda pendiente de un cambio de contrato posterior.",
	},
]

const usdc = (stroops: string): string => {
	const n = Number(stroops)
	if (!Number.isFinite(n)) return "—"
	return `$${(n / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDC`
}

const fmtDate = (epochSeconds: string): string => {
	const n = Number(epochSeconds)
	if (!Number.isFinite(n)) return epochSeconds
	return new Date(n * 1000).toISOString().slice(0, 10)
}

const fmtTs = (iso: string): string => {
	const d = new Date(iso)
	return Number.isNaN(d.getTime())
		? iso
		: `${d.toISOString().replace("T", " ").slice(0, 16)} UTC`
}

const shortWallet = (wallet: string): string =>
	wallet.length > 12 ? `${wallet.slice(0, 6)}...${wallet.slice(-4)}` : wallet

export function generateAgreementPdf(input: {
	payload: AgreementPayload
	hash: string
	acceptances: AgreementAcceptance[]
	otherAcceptanceCount: number
	generatedAt?: string
}): Uint8Array {
	const { payload, hash } = input
	const doc = new PdfWriter(payload.contractId || "", "Testnet")

	doc.fillRect(0, PAGE_HEIGHT - 74, 595.28, 74, 0.059, 0.09, 0.165)
	doc.fillRect(0, PAGE_HEIGHT - 78, 595.28, 4, 0.055, 0.647, 0.914)
	doc.drawText(
		"ADENDA — Acuerdo fiduciario entre empresa y cliente",
		MARGIN_X,
		PAGE_HEIGHT - 30,
		15,
		true,
		[1, 1, 1],
	)
	doc.drawText(
		`Generado: ${fmtTs(input.generatedAt ?? new Date().toISOString())}  |  Registro off-chain`,
		MARGIN_X,
		PAGE_HEIGHT - 48,
		9,
		false,
		[0.78, 0.85, 0.94],
	)
	doc.drawText(
		`Hash del acuerdo: ${hash}`,
		MARGIN_X,
		PAGE_HEIGHT - 62,
		8.5,
		false,
		[0.56, 0.78, 0.95],
	)
	doc.y = PAGE_HEIGHT - 96

	doc.drawSectionTitle("Proyecto")
	doc.drawText(payload.name, MARGIN_X, doc.y, 13, true, [0.059, 0.09, 0.165])
	doc.y -= 16
	doc.drawText(
		`Estado: ${payload.status}  |  Alcance revision ${payload.scopeRevision} (${payload.scopeAccepted ? "aceptado" : "pendiente de aceptacion"})`,
		MARGIN_X,
		doc.y,
		9.5,
		false,
		[0.24, 0.32, 0.43],
	)
	doc.y -= 14
	for (const line of wrapText(
		`Alcance: ${payload.scopeHash}`,
		CONTENT_WIDTH,
		8.5,
	)) {
		doc.ensureSpace(13)
		doc.drawText(line, MARGIN_X, doc.y, 8.5, false, [0.2, 0.25, 0.33])
		doc.y -= 12
	}

	doc.drawSectionTitle("Partes")
	for (const party of payload.parties) {
		doc.ensureSpace(26)
		doc.drawText(
			`${party.email} — ${ROLE_ES[party.role] ?? party.role}`,
			MARGIN_X,
			doc.y,
			9.5,
			true,
			[0.059, 0.09, 0.165],
		)
		doc.y -= 13
		const wallets = party.wallets.length
			? party.wallets.map(shortWallet).join(", ")
			: "sin wallet vinculada"
		doc.drawText(
			`Wallets: ${wallets}`,
			MARGIN_X + 8,
			doc.y,
			8.5,
			false,
			[0.2, 0.25, 0.33],
		)
		doc.y -= 12
	}

	doc.drawSectionTitle("Alcance de referencia y terminos")
	doc.ensureSpace(14)
	doc.drawText(
		`Pago: ${payload.payoutMode === "AllOrNothing" ? "al cierre total" : "por entregable"}  |  Administra: ${shortWallet(payload.admin)}  |  Financia: ${shortWallet(payload.funder)}`,
		MARGIN_X,
		doc.y,
		8.5,
		false,
		[0.2, 0.25, 0.33],
	)
	doc.y -= 13
	for (const line of wrapText(
		payload.description || "Sin descripcion registrada.",
		CONTENT_WIDTH,
		9.5,
	)) {
		doc.ensureSpace(14)
		doc.drawText(line, MARGIN_X, doc.y, 9.5, false, [0.2, 0.25, 0.33])
		doc.y -= 13
	}
	for (const term of AGREEMENT_TERMS_ES) {
		doc.ensureSpace(26)
		doc.drawText(term.title, MARGIN_X, doc.y, 9.5, true, [0.059, 0.09, 0.165])
		doc.y -= 13
		for (const line of wrapText(term.body, CONTENT_WIDTH, 9)) {
			doc.ensureSpace(13)
			doc.drawText(line, MARGIN_X + 8, doc.y, 9, false, [0.2, 0.25, 0.33])
			doc.y -= 12
		}
		doc.y -= 2
	}

	doc.drawSectionTitle("Importes y entregables")
	let total = 0
	payload.deliverables.forEach((node, index) => {
		doc.ensureSpace(52)
		const amount = Number(node.amount)
		if (Number.isFinite(amount)) total += amount
		doc.drawText(
			`#${index + 1} ${node.title} — ${usdc(node.amount)}`,
			MARGIN_X,
			doc.y,
			10,
			true,
			[0.059, 0.09, 0.165],
		)
		doc.y -= 13
		doc.drawText(
			`Limite: ${fmtDate(node.deadline)}  |  Cobra: ${shortWallet(node.payee)}`,
			MARGIN_X + 8,
			doc.y,
			8.5,
			false,
			[0.24, 0.32, 0.43],
		)
		doc.y -= 12
		for (const line of wrapText(
			node.description || "Sin descripcion.",
			CONTENT_WIDTH - 8,
			8.5,
		)) {
			doc.ensureSpace(12)
			doc.drawText(line, MARGIN_X + 8, doc.y, 8.5, false, [0.2, 0.25, 0.33])
			doc.y -= 11
		}
		doc.y -= 2
	})
	doc.ensureSpace(16)
	doc.drawText(
		`Total del acuerdo: ${usdc(String(Math.round(total)))}`,
		MARGIN_X,
		doc.y,
		11,
		true,
		[0.07, 0.38, 0.28],
	)
	doc.y -= 16

	doc.drawSectionTitle("Firmas y aceptaciones")
	if (input.acceptances.length === 0 && input.otherAcceptanceCount === 0) {
		doc.ensureSpace(14)
		doc.drawText(
			"Sin firmas registradas todavia.",
			MARGIN_X,
			doc.y,
			9.5,
			false,
			[0.42, 0.48, 0.56],
		)
		doc.y -= 14
	}
	for (const entry of input.acceptances) {
		doc.ensureSpace(64)
		const top = doc.y
		doc.strokeRect(MARGIN_X, top - 46, CONTENT_WIDTH, 50, 0.82, 0.86, 0.91, 0.7)
		doc.drawText(
			`Firmado: ${entry.email} — ${ROLE_ES[entry.role] ?? entry.role}`,
			MARGIN_X + 8,
			top,
			9.5,
			true,
			[0.059, 0.09, 0.165],
		)
		doc.drawText(
			`Wallet: ${entry.wallet ? shortWallet(entry.wallet) : "sin wallet vinculada"}  |  Fecha: ${fmtTs(entry.acceptedAt)}`,
			MARGIN_X + 8,
			top - 14,
			8.5,
			false,
			[0.2, 0.25, 0.33],
		)
		doc.drawText(
			`Hash aceptado: ${entry.hash}`,
			MARGIN_X + 8,
			top - 28,
			7.5,
			false,
			[0.07, 0.38, 0.28],
		)
		doc.drawText(
			"Firma off-chain registrada en Adenda",
			MARGIN_X + 8,
			top - 40,
			7.5,
			false,
			[0.42, 0.48, 0.56],
		)
		doc.y = top - 56
	}
	const pending = payload.parties.filter(
		(party) =>
			!input.acceptances.some((entry) => entry.userId === party.userId),
	)
	for (const party of pending) {
		doc.ensureSpace(14)
		doc.drawText(
			`Pendiente de firma: ${party.email} (${ROLE_ES[party.role] ?? party.role})`,
			MARGIN_X,
			doc.y,
			9,
			false,
			[0.55, 0.35, 0.1],
		)
		doc.y -= 13
	}
	if (input.otherAcceptanceCount > 0) {
		doc.ensureSpace(14)
		doc.drawText(
			`+ ${input.otherAcceptanceCount} firma(s) registrada(s) de otras partes (visibilidad limitada por rol).`,
			MARGIN_X,
			doc.y,
			8.5,
			false,
			[0.42, 0.48, 0.56],
		)
		doc.y -= 13
	}

	doc.ensureSpace(26)
	doc.drawText(
		`Registro off-chain. Hash del acuerdo: ${hash}`,
		MARGIN_X,
		doc.y - 2,
		8,
		true,
		[0.07, 0.38, 0.28],
	)
	doc.y -= 14
	for (const line of wrapText(
		"El anclaje del hash en cadena (meta_hash) queda pendiente de un cambio de contrato posterior.",
		CONTENT_WIDTH,
		8,
	)) {
		doc.ensureSpace(12)
		doc.drawText(line, MARGIN_X, doc.y, 8, false, [0.42, 0.48, 0.56])
		doc.y -= 11
	}

	return doc.finalize()
}
