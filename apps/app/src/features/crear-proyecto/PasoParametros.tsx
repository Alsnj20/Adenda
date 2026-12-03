import { type FormEvent, type RefObject } from "react"
import { type PayoutMode } from "../../lib/adenda-client"
import { botonPrimario, campo, panel } from "../../styles/controles"

const entradaBase = `${campo} w-full text-base sm:text-sm disabled:cursor-default disabled:bg-fondo disabled:text-texto-secundario read-only:bg-fondo read-only:text-texto-secundario user-invalid:border-riesgo-texto user-invalid:bg-riesgo-fondo`
const entradaMono = `${entradaBase} font-etiqueta text-[0.875rem]`

interface Props {
	headingRef: RefObject<HTMLHeadingElement | null>
	address: string | null | undefined
	officialUsdc: string
	projectName: string
	clientName: string
	projectDesc: string
	funder: string
	arbiter: string
	payoutMode: PayoutMode
	creatingProject: boolean
	onProjectNameChange: (value: string) => void
	onClientNameChange: (value: string) => void
	onProjectDescChange: (value: string) => void
	onFunderChange: (value: string) => void
	onArbiterChange: (value: string) => void
	onPayoutModeChange: (value: PayoutMode) => void
	onSubmit: (e: FormEvent<HTMLFormElement>) => void
}

export function PasoParametros({
	headingRef,
	address,
	officialUsdc,
	projectName,
	clientName,
	projectDesc,
	funder,
	arbiter,
	payoutMode,
	creatingProject,
	onProjectNameChange,
	onClientNameChange,
	onProjectDescChange,
	onFunderChange,
	onArbiterChange,
	onPayoutModeChange,
	onSubmit,
}: Props) {
	return (
		<form
			onSubmit={onSubmit}
			className={`${panel} grid min-w-0 gap-4 md:p-6`}
			aria-labelledby="paso-1-titulo"
		>
			<div>
				<h2
					id="paso-1-titulo"
					ref={headingRef}
					tabIndex={-1}
					className="m-0 font-marca text-xl leading-snug font-bold text-texto"
				>
					Paso 1 · Parámetros del proyecto
				</h2>
				<p className="mt-1 mb-0 text-sm text-texto-secundario">
					Tu wallet conectada actuará como <strong>Admin / PM</strong>.
				</p>
			</div>

			{!address && (
				<div
					className="rounded-panel border border-revision-texto/20 bg-revision-fondo px-4 py-3 text-sm font-medium text-revision-texto"
					role="status"
				>
					Conecta Varial u otra wallet, o selecciona un actor Testnet para actuar
					como Admin
					/ PM y habilitar la firma en Stellar.
				</div>
			)}

			<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
				<div className="flex min-w-0 flex-col gap-1">
					<label
						className="text-sm font-semibold text-texto"
						htmlFor="setup-admin"
					>
						Admin / PM (wallet conectada)
					</label>
					<input
						id="setup-admin"
						name="admin"
						type="text"
						className={entradaMono}
						value={address || ""}
						placeholder="Conecta tu wallet arriba"
						readOnly
						disabled
					/>
				</div>

				<div className="flex min-w-0 flex-col gap-1">
					<label
						className="text-sm font-semibold text-texto"
						htmlFor="setup-funder"
					>
						Dirección Funder / Cliente (G…){" "}
						<span className="text-riesgo-texto" aria-hidden="true">
							*
						</span>
					</label>
					<input
						id="setup-funder"
						name="funder"
						type="text"
						className={entradaMono}
						value={funder}
						onChange={(e) => onFunderChange(e.target.value)}
						placeholder="G..."
						autoCorrect="off"
						autoCapitalize="none"
						spellCheck={false}
						enterKeyHint="next"
						required
					/>
				</div>

				<div className="flex min-w-0 flex-col gap-1">
					<label
						className="text-sm font-semibold text-texto"
						htmlFor="setup-arbiter"
					>
						Árbitro Neutral (opcional)
					</label>
					<span
						id="setup-arbiter-hint"
						className="text-xs text-texto-secundario"
					>
						Vacío para esquema 2-de-2 entre PM y Cliente.
					</span>
					<input
						id="setup-arbiter"
						name="arbiter"
						type="text"
						className={entradaMono}
						value={arbiter}
						onChange={(e) => onArbiterChange(e.target.value)}
						placeholder="G..."
						aria-describedby="setup-arbiter-hint"
						autoCorrect="off"
						autoCapitalize="none"
						spellCheck={false}
						enterKeyHint="next"
					/>
				</div>

				<div className="flex min-w-0 flex-col gap-1">
					<label
						className="text-sm font-semibold text-texto"
						htmlFor="setup-token"
					>
						Token USDC oficial (solo lectura)
					</label>
					<span id="setup-token-hint" className="text-xs text-texto-secundario">
						Obtenido desde la configuración del contrato.
					</span>
					<input
						id="setup-token"
						name="officialUsdc"
						type="text"
						className={entradaMono}
						value={officialUsdc}
						placeholder="Cargando desde get_config()..."
						aria-describedby="setup-token-hint"
						readOnly
						disabled
					/>
				</div>

				<div className="flex min-w-0 flex-col gap-1">
					<label
						className="text-sm font-semibold text-texto"
						htmlFor="setup-name"
					>
						Nombre del proyecto (off-chain)
					</label>
					<input
						id="setup-name"
						name="projectName"
						type="text"
						className={entradaBase}
						value={projectName}
						onChange={(e) => onProjectNameChange(e.target.value)}
						placeholder="Ej. AndesTech — Portal Minero"
						enterKeyHint="next"
					/>
				</div>

				<div className="flex min-w-0 flex-col gap-1">
					<label
						className="text-sm font-semibold text-texto"
						htmlFor="setup-client"
					>
						Nombre del cliente (off-chain)
					</label>
					<input
						id="setup-client"
						name="clientName"
						type="text"
						className={entradaBase}
						value={clientName}
						onChange={(e) => onClientNameChange(e.target.value)}
						placeholder="Ej. Minera del Sur S.A."
						enterKeyHint="next"
					/>
				</div>
			</div>

			<fieldset className="m-0 min-w-0 border-0 p-0">
				<legend className="mb-2 p-0 text-sm font-semibold text-texto">
					Modo de pago{" "}
					<span className="text-riesgo-texto" aria-hidden="true">
						*
					</span>
				</legend>
				<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
					<label
						htmlFor="modo-entregables"
						className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-panel border px-4 py-3 ${
							payoutMode === "ByDeliverable"
								? "border-foco bg-fondo ring-1 ring-foco"
								: "border-borde bg-superficie"
						}`}
					>
						<input
							id="modo-entregables"
							type="radio"
							name="payoutMode"
							value="ByDeliverable"
							className="mt-1 size-[18px] shrink-0 accent-foco"
							checked={payoutMode === "ByDeliverable"}
							onChange={() => onPayoutModeChange("ByDeliverable")}
						/>
						<span className="grid min-w-0 gap-1">
							<span className="text-[0.9375rem] font-semibold text-texto">
								Por entregables (ByDeliverable)
							</span>
							<span className="text-xs leading-relaxed text-texto-secundario">
								Cada entregable aprobado se cobra por separado.
							</span>
						</span>
					</label>

					<label
						htmlFor="modo-todo-o-nada"
						className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-panel border px-4 py-3 ${
							payoutMode === "AllOrNothing"
								? "border-foco bg-fondo ring-1 ring-foco"
								: "border-borde bg-superficie"
						}`}
					>
						<input
							id="modo-todo-o-nada"
							type="radio"
							name="payoutMode"
							value="AllOrNothing"
							className="mt-1 size-[18px] shrink-0 accent-foco"
							checked={payoutMode === "AllOrNothing"}
							onChange={() => onPayoutModeChange("AllOrNothing")}
						/>
						<span className="grid min-w-0 gap-1">
							<span className="text-[0.9375rem] font-semibold text-texto">
								Todo o nada (AllOrNothing)
							</span>
							<span className="text-xs leading-relaxed text-texto-secundario">
								Solo se libera cuando el 100% de entregables están aprobados.
							</span>
						</span>
					</label>
				</div>
			</fieldset>

			<div className="flex min-w-0 flex-col gap-1">
				<label
					className="text-sm font-semibold text-texto"
					htmlFor="setup-desc"
				>
					Descripción (off-chain)
				</label>
				<textarea
					id="setup-desc"
					name="projectDesc"
					rows={2}
					className={`${campo} min-h-[88px] w-full resize-y text-base sm:text-sm user-invalid:border-riesgo-texto user-invalid:bg-riesgo-fondo`}
					value={projectDesc}
					onChange={(e) => onProjectDescChange(e.target.value)}
					placeholder="Alcance general del proyecto..."
				/>
			</div>

			<div className="flex flex-col-reverse gap-2 border-t border-borde pt-3 md:flex-row md:items-center md:justify-end">
				<button
					type="submit"
					className={`${botonPrimario} cursor-pointer disabled:cursor-not-allowed disabled:opacity-55`}
					disabled={creatingProject || !address}
				>
					{creatingProject
						? "Creando proyecto en Stellar..."
						: "Crear proyecto y continuar →"}
				</button>
			</div>
		</form>
	)
}
