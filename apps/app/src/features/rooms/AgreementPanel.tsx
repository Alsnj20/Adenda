import { useCallback, useEffect, useState } from "react"
import { formatUsdc, shortAddr } from "../../lib/adenda-format"
import { botonPrimario, botonSecundario, panel } from "../../styles/controles"
import { type Room, roomApi } from "./room-api"
export interface AgreementAcceptanceView {
	userId: string
	email: string
	role: string
	wallet: string | null
	hash: string
	acceptedAt: string
}

export interface AgreementView {
	hash: string
	revision: number
	scopeHash: string
	scopeAccepted: boolean
	name: string
	status: string
	payoutMode: "ByDeliverable" | "AllOrNothing"
	description: string
	deliverables: {
		title: string
		description: string
		payee: string
		amount: string
		deadline: string
		dependencies: string[]
	}[]
	parties: { email: string; role: string; wallets: string[] }[]
	acceptances: AgreementAcceptanceView[]
	otherAcceptanceCount: number
	acceptedByMe: boolean
}

export function shortAgreementHash(hash: string): string {
	return hash.length > 16 ? `${hash.slice(0, 10)}…${hash.slice(-6)}` : hash
}

export function formatAgreementDate(iso: string): string {
	const time = Date.parse(iso)
	if (Number.isNaN(time)) return iso
	return new Date(time).toLocaleString("es", {
		dateStyle: "medium",
		timeStyle: "short",
	})
}

export function agreementRoleEs(role: string): string {
	if (role === "business") return "Empresa"
	if (role === "client") return "Cliente"
	if (role === "provider") return "Proveedor"
	return role
}

export function formatAgreementAmount(stroops: string): string {
	try {
		return formatUsdc(BigInt(stroops))
	} catch {
		return "—"
	}
}

const NO_SCOPE_HINT =
	"El acuerdo fiduciario estará disponible cuando la empresa publique el alcance del proyecto."

export function hintSinAcuerdo(params: {
	error: string | null
	view: AgreementView | null
	status: string
}): string {
	if (!params.error && !params.view && params.status !== "draft") {
		return "Esta sala se activó sin alcance versionado: no hay acuerdo para firmar."
	}
	if (params.error?.includes("scope") || params.error?.includes("alcance")) {
		return NO_SCOPE_HINT
	}
	return params.error ?? NO_SCOPE_HINT
}

export function AgreementPanel({
	room,
	path,
	wallet = null,
}: {
	room: Room
	path: string
	wallet?: string | null
}) {
	const [view, setView] = useState<AgreementView | null>(null)
	const [loading, setLoading] = useState(true)
	const [error, setError] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)
	const [notice, setNotice] = useState<string | null>(null)

	const load = useCallback(async () => {
		setLoading(true)
		setError(null)
		try {
			const res = await roomApi<{ agreement: AgreementView | null }>(
				`${path}/agreement`,
			)
			setView(res.agreement)
		} catch (loadError) {
			setView(null)
			setError(
				loadError instanceof Error ? loadError.message : String(loadError),
			)
		} finally {
			setLoading(false)
		}
	}, [path])

	useEffect(() => {
		void load()
	}, [load])

	const sign = async () => {
		if (!view || busy) return
		setBusy(true)
		setError(null)
		setNotice(null)
		try {
			await roomApi(`${path}/agreement/accept`, {
				hash: view.hash,
				...(wallet ? { wallet } : {}),
			})
			setNotice("Acuerdo firmado y registrado fuera de cadena.")
			await load()
		} catch (signError) {
			setError(
				signError instanceof Error ? signError.message : String(signError),
			)
		} finally {
			setBusy(false)
		}
	}

	const total = (view?.deliverables ?? []).reduce((sum, node) => {
		try {
			return sum + BigInt(node.amount)
		} catch {
			return sum
		}
	}, 0n)

	return (
		<section className={`${panel} grid min-w-0 gap-4 md:p-6`}>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="grid gap-1">
					<span className="font-etiqueta text-xs text-texto-secundario">
						ACUERDO FIDUCIARIO · REVISIÓN {view?.revision ?? "—"}
					</span>
					<h2 className="m-0 font-marca text-xl font-medium text-texto">
						Acuerdo entre empresa y cliente
					</h2>
					{view && (
						<p className="m-0 font-etiqueta text-xs break-all text-texto-secundario">
							Hash {shortAgreementHash(view.hash)}
						</p>
					)}
				</div>
				<span
					className={`rounded-control px-2.5 py-1 font-etiqueta text-xs font-medium ${
						view?.acceptedByMe
							? "bg-exito-fondo text-exito-texto"
							: "bg-revision-fondo text-revision-texto"
					}`}
				>
					{view?.acceptedByMe ? "Firmado por ti" : "Pendiente de tu firma"}
				</span>
			</div>

			{loading && (
				<p className="m-0 text-sm text-texto-secundario">Cargando acuerdo…</p>
			)}

			{!loading && (error || !view) && (
				<p className="m-0 text-sm text-texto-secundario">
					{hintSinAcuerdo({ error, view, status: room.status })}
				</p>
			)}

			{view && (
				<>
					<p className="m-0 text-sm text-texto-secundario">
						{view.description || "Sin descripción registrada."} El PDF incluye
						los términos completos, los importes por entregable y los bloques de
						firma.
					</p>

					<dl className="m-0 grid gap-3 border-0 border-y border-solid border-borde py-3 text-sm sm:grid-cols-3">
						<div className="grid gap-0.5">
							<dt className="font-etiqueta text-xs text-texto-secundario">
								Modalidad de pago
							</dt>
							<dd className="m-0 font-medium text-texto">
								{view.payoutMode === "ByDeliverable"
									? "Pago por entregable"
									: "Pago al cierre total"}
							</dd>
						</div>
						<div className="grid gap-0.5">
							<dt className="font-etiqueta text-xs text-texto-secundario">
								Entregables
							</dt>
							<dd className="m-0 font-medium text-texto">
								{view.deliverables.length}
							</dd>
						</div>
						<div className="grid gap-0.5">
							<dt className="font-etiqueta text-xs text-texto-secundario">
								Total del acuerdo
							</dt>
							<dd className="m-0 font-medium text-texto">
								{formatAgreementAmount(String(total))}
							</dd>
						</div>
					</dl>

					<div className="grid gap-2">
						<h3 className="m-0 font-marca text-base font-medium text-texto">
							Firmas ({view.acceptances.length}
							{view.otherAcceptanceCount > 0
								? ` + ${view.otherAcceptanceCount} de otras partes`
								: ""}
							)
						</h3>
						{view.acceptances.length === 0 &&
							view.otherAcceptanceCount === 0 && (
								<p className="m-0 text-sm text-texto-secundario">
									Todavía no hay firmas registradas.
								</p>
							)}
						<ul className="m-0 grid list-none gap-2 p-0">
							{view.acceptances.map((entry) => (
								<li
									key={`${entry.userId}-${entry.acceptedAt}`}
									className="grid gap-0.5 rounded-control border border-solid border-borde p-3 text-sm"
								>
									<span className="font-medium text-texto">
										{entry.email} · {agreementRoleEs(entry.role)}
									</span>
									<span className="font-etiqueta text-xs text-texto-secundario">
										{entry.wallet
											? shortAddr(entry.wallet)
											: "Sin wallet vinculada"}{" "}
										· {formatAgreementDate(entry.acceptedAt)}
									</span>
								</li>
							))}
							{view.parties
								.filter(
									(party) =>
										!view.acceptances.some(
											(entry) =>
												entry.email.toLowerCase() === party.email.toLowerCase(),
										),
								)
								.map((party) => (
									<li
										key={party.email}
										className="grid gap-0.5 rounded-control border border-dashed border-solid border-borde p-3 text-sm"
									>
										<span className="text-texto-secundario">
											Pendiente de firma: {party.email} ·{" "}
											{agreementRoleEs(party.role)}
										</span>
									</li>
								))}
						</ul>
					</div>

					{notice && (
						<p role="status" className="m-0 text-sm text-exito-texto">
							{notice}
						</p>
					)}
					{error && (
						<p role="alert" className="m-0 text-sm text-peligro">
							{error}
						</p>
					)}

					<div className="flex flex-wrap gap-2">
						<a
							className={botonSecundario}
							href={`${path}/agreement.pdf`}
							download={`acuerdo-fiduciario-${room.projectId.slice(0, 8)}.pdf`}
						>
							Descargar PDF
						</a>
						<button
							type="button"
							className={botonPrimario}
							disabled={busy || view.acceptedByMe}
							onClick={() => void sign()}
						>
							{view.acceptedByMe
								? "Ya firmaste este acuerdo"
								: busy
									? "Firmando…"
									: "Firmar acuerdo"}
						</button>
					</div>
					<p className="m-0 font-etiqueta text-xs text-texto-secundario">
						Al firmar aceptas el hash {shortAgreementHash(view.hash)}. Registro
						off-chain; el anclaje en cadena queda pendiente.
					</p>
				</>
			)}
		</section>
	)
}
