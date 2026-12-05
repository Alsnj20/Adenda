import { campo } from "../../styles/controles"
import type { Scope } from "./room-api"
import { type OpcionWallet, WalletSelect } from "./TarjetaEntregableForm"

const MODOS_PAGO = [
	{
		id: "ByDeliverable" as const,
		titulo: "Por entregable",
		detalle:
			"Cada entregable aprobado se libera de inmediato a su responsable.",
	},
	{
		id: "AllOrNothing" as const,
		titulo: "Al final (todo o nada)",
		detalle: "Los montos se suman y se liberan juntos al aprobar el 100%.",
	},
] as const

export function ReglasAcuerdoForm({
	description,
	payoutMode,
	admin,
	funder,
	arbiter,
	businessWallets,
	clientWallets,
	arbiterWallets,
	onDescriptionChange,
	onPayoutModeChange,
	onAdminChange,
	onFunderChange,
	onArbiterChange,
}: {
	description: string
	payoutMode: Scope["payoutMode"]
	admin: string
	funder: string
	arbiter: string
	businessWallets: OpcionWallet[]
	clientWallets: OpcionWallet[]
	arbiterWallets: OpcionWallet[]
	onDescriptionChange: (value: string) => void
	onPayoutModeChange: (value: Scope["payoutMode"]) => void
	onAdminChange: (value: string) => void
	onFunderChange: (value: string) => void
	onArbiterChange: (value: string) => void
}) {
	return (
		<>
			<label className="grid min-w-0 gap-1.5 text-xs font-medium text-texto">
				<span className="flex items-baseline justify-between gap-2">
					<span>Descripción del proyecto</span>
					<span className="font-etiqueta text-[11px] font-normal text-texto-secundario">
						{description.length}/500
					</span>
				</span>
				<textarea
					className={`${campo} min-h-24 max-h-56 w-full resize-y py-2.5 leading-relaxed`}
					rows={3}
					maxLength={500}
					placeholder="Resume el objetivo, entregables clave y condiciones del acuerdo..."
					value={description}
					onChange={(event) => onDescriptionChange(event.target.value)}
				/>
			</label>

			<div className="grid gap-2">
				<span className="flex flex-wrap items-baseline gap-2 text-xs font-medium text-texto">
					<span>Modo de pago</span>
					<span className="font-normal text-texto-secundario">
						· Selecciona uno
					</span>
				</span>
				<div
					role="radiogroup"
					aria-label="Modo de pago"
					className="grid gap-3 sm:grid-cols-2"
				>
					{MODOS_PAGO.map((opcion) => {
						const activo = payoutMode === opcion.id
						return (
							<label
								key={opcion.id}
								className={`flex cursor-pointer items-start justify-between gap-3 border border-solid p-4 text-left focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-navegacion transition-all duration-150 ${
									activo
										? "border-navegacion bg-superficie-menta text-texto"
										: "border-borde bg-superficie text-texto hover:border-navegacion/50 hover:bg-fondo-niebla"
								}`}
							>
								<input
									type="radio"
									name="modo-pago"
									value={opcion.id}
									checked={activo}
									onChange={() => onPayoutModeChange(opcion.id)}
									className="sr-only"
								/>
								<span className="grid gap-1">
									<span className="font-marca text-sm font-medium text-texto">
										{opcion.titulo}
									</span>
									<span className="text-xs leading-relaxed text-texto-secundario">
										{opcion.detalle}
									</span>
								</span>
								<span
									aria-hidden="true"
									className={`mt-0.5 grid size-5 shrink-0 place-items-center font-etiqueta text-[11px] font-semibold ${
										activo
											? "bg-navegacion text-accion"
											: "border border-solid border-texto-secundario/40 bg-transparent"
									}`}
								>
									{activo ? "✓" : ""}
								</span>
							</label>
						)
					})}
				</div>
			</div>

			<div className="grid gap-3 md:grid-cols-3">
				<WalletSelect
					label="Wallet de la empresa"
					wallets={businessWallets}
					value={admin}
					onChange={onAdminChange}
				/>
				<WalletSelect
					label="Wallet del cliente"
					wallets={clientWallets}
					value={funder}
					onChange={onFunderChange}
				/>
				<WalletSelect
					label="Wallet del árbitro"
					wallets={arbiterWallets}
					value={arbiter}
					onChange={onArbiterChange}
				/>
			</div>
		</>
	)
}
