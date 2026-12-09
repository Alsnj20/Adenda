import { paymentAssetSymbol } from "@stellar-scaffold/app-lib"
import { shortAddr } from "../../lib/adenda-format"
import { campo } from "../../styles/controles"
import { SelectorFechaHora } from "./SelectorFechaHora"

export type DraftNode = {
	title: string
	description: string
	payee: string
	amount: string
	deadline: string
	dependencies: string[]
}

export type OpcionWallet = {
	address: string
	etiqueta: string
}

export function WalletSelect({
	label,
	puntoColor,
	wallets,
	value,
	onChange,
}: {
	label: string
	puntoColor?: string
	wallets: OpcionWallet[]
	value: string
	onChange: (value: string) => void
}) {
	return (
		<label className="grid min-w-0 gap-1.5 text-xs font-medium text-texto-secundario">
			<span className="inline-flex items-center gap-1.5 text-texto">
				{puntoColor && (
					<span
						className={`size-2 shrink-0 ${puntoColor}`}
						aria-hidden="true"
					/>
				)}
				<span>{label}</span>
			</span>
			<select
				className={`${campo} w-full`}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				required
			>
				<option value="">
					{wallets.length ? "Selecciona una wallet" : "Sin wallets vinculadas"}
				</option>
				{wallets.map((wallet) => (
					<option key={wallet.address} value={wallet.address}>
						{wallet.etiqueta} · {shortAddr(wallet.address)}
					</option>
				))}
			</select>
		</label>
	)
}

export function TarjetaEntregableForm({
	row,
	index,
	previos,
	payees,
	abierto,
	puedeQuitar,
	alAlternar,
	alActualizar,
	alAlternarDep,
	alQuitar,
}: {
	row: DraftNode
	index: number
	previos: DraftNode[]
	payees: OpcionWallet[]
	abierto: boolean
	puedeQuitar: boolean
	alAlternar: () => void
	alActualizar: (
		field: Exclude<keyof DraftNode, "dependencies">,
		value: string,
	) => void
	alAlternarDep: (depId: string) => void
	alQuitar: () => void
}) {
	const numero = String(index + 1).padStart(2, "0")
	const montoNum = Number(row.amount)
	const montoValido = Number.isFinite(montoNum) && montoNum > 0

	return (
		<article
			className={`border-0 border-s-2 border-solid transition-colors ${
				abierto
					? "border-s-navegacion/45 bg-fondo-niebla"
					: "border-s-borde bg-fondo-niebla/70 hover:bg-fondo-niebla"
			}`}
		>
			<div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
				<button
					type="button"
					onClick={alAlternar}
					aria-expanded={abierto}
					className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 border-0 bg-transparent p-0 text-left"
				>
					<span className="inline-flex h-7 min-w-7 shrink-0 items-center justify-center bg-superficie px-1.5 font-etiqueta text-xs text-texto-secundario">
						{numero}
					</span>
					<div className="grid min-w-0 gap-0.5">
						<span className="truncate font-marca text-base font-medium text-texto">
							{row.title.trim() || `Entregable ${index + 1}`}
						</span>
						<span className="flex flex-wrap items-center gap-2 font-etiqueta text-[11px] text-texto-secundario">
							<span>
								{montoValido
									? `${montoNum.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${paymentAssetSymbol}`
									: `Sin monto`}
							</span>
							{row.dependencies.length > 0 && (
								<span>· Espera #{row.dependencies.join(", #")}</span>
							)}
						</span>
					</div>
				</button>

				<div className="flex items-center gap-2">
					{puedeQuitar && (
						<button
							type="button"
							onClick={alQuitar}
							className="min-h-8 cursor-pointer border-0 bg-transparent px-2 font-etiqueta text-[11px] text-texto-secundario transition-colors hover:text-rojo-alto"
						>
							Quitar
						</button>
					)}
					<button
						type="button"
						onClick={alAlternar}
						aria-label={abierto ? "Colapsar entregable" : "Expandir entregable"}
						className="grid size-8 cursor-pointer place-items-center border-0 bg-superficie font-etiqueta text-xs text-texto-secundario hover:text-texto"
					>
						{abierto ? "−" : "+"}
					</button>
				</div>
			</div>

			{abierto && (
				<div className="grid gap-4 border-0 border-t border-solid border-borde/70 px-4 pt-4 pb-5 sm:px-5">
					<div className="grid gap-3 md:grid-cols-2">
						<label className="grid min-w-0 gap-1.5 text-xs font-medium text-texto">
							Título
							<input
								className={`${campo} w-full bg-superficie`}
								placeholder="Ej. Diseño de interfaz, Instalación eléctrica..."
								value={row.title}
								onChange={(event) => alActualizar("title", event.target.value)}
								required
							/>
						</label>
						<label className="grid min-w-0 gap-1.5 text-xs font-medium text-texto">
							Descripción breve
							<input
								className={`${campo} w-full bg-superficie`}
								placeholder="Qué evidencia demuestra que se completó"
								value={row.description}
								onChange={(event) =>
									alActualizar("description", event.target.value)
								}
							/>
						</label>
					</div>

					<div className="grid gap-3 md:grid-cols-3">
						<WalletSelect
							label="Responsable"
							wallets={payees}
							value={row.payee}
							onChange={(value) => alActualizar("payee", value)}
						/>
						<label className="grid min-w-0 gap-1.5 text-xs font-medium text-texto">
							Monto ({paymentAssetSymbol})
							<input
								className={`${campo} w-full bg-superficie font-etiqueta`}
								type="number"
								min="0.0000001"
								step="0.0000001"
								placeholder="0.00"
								value={row.amount}
								onChange={(event) => alActualizar("amount", event.target.value)}
								required
							/>
						</label>
						<div className="grid min-w-0 gap-1.5 text-xs font-medium text-texto">
							<span>Fecha límite</span>
							<SelectorFechaHora
								value={row.deadline}
								onChange={(value) => alActualizar("deadline", value)}
								required
							/>
						</div>
					</div>

					{previos.length > 0 && (
						<div className="grid gap-2">
							<span className="text-xs font-medium text-texto">
								Depende de entregables previos{" "}
								<span className="font-normal text-texto-secundario">
									(opcional)
								</span>
							</span>
							<div className="flex flex-wrap gap-2">
								{previos.map((prev, pIdx) => {
									const depId = String(pIdx + 1)
									const activa = row.dependencies.includes(depId)
									return (
										<button
											key={depId}
											type="button"
											onClick={() => alAlternarDep(depId)}
											aria-pressed={activa}
											className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 border border-solid px-3 py-1 font-etiqueta text-[11px] transition-colors ${
												activa
													? "border-navegacion/55 bg-superficie-menta font-medium text-texto"
													: "border-borde bg-superficie text-texto-secundario hover:border-navegacion/40 hover:text-texto"
											}`}
										>
											<span
												aria-hidden="true"
												className={activa ? "text-verde-ir" : ""}
											>
												{activa ? "✓" : "+"}
											</span>
											<span>
												#{depId} {prev.title.trim() || `Entregable ${depId}`}
											</span>
										</button>
									)
								})}
							</div>
						</div>
					)}
				</div>
			)}
		</article>
	)
}
