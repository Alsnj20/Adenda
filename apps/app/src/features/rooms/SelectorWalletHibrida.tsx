import { useEffect, useRef, useState } from "react"
import { useWallet } from "../../hooks/useWallet"
import { formatUsdc, shortAddr } from "../../lib/adenda-format"
import { botonPrimario, botonSecundario } from "../../styles/controles"

export function SelectorWalletTopbar({
	busy,
	onRun,
}: {
	busy: boolean
	onRun: (work: () => Promise<unknown>, notice?: string) => void
}) {
	const {
		address,
		activeActor,
		actors,
		usdcBalance,
		walletMode,
		isTestnetKeyring,
		selectActor,
		connectRealWallet,
		disconnect,
	} = useWallet()
	const [abierto, setAbierto] = useState(false)
	const contenedor = useRef<HTMLDivElement>(null)

	useEffect(() => {
		if (!abierto) return
		const alClickFuera = (event: MouseEvent) => {
			if (!contenedor.current?.contains(event.target as Node)) {
				setAbierto(false)
			}
		}
		const alEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape") setAbierto(false)
		}
		document.addEventListener("mousedown", alClickFuera)
		document.addEventListener("keydown", alEscape)
		return () => {
			document.removeEventListener("mousedown", alClickFuera)
			document.removeEventListener("keydown", alEscape)
		}
	}, [abierto])

	const etiquetaBoton = address
		? activeActor
			? `${activeActor.label} · ${shortAddr(address)}`
			: shortAddr(address)
		: "Conectar wallet"

	return (
		<div ref={contenedor} className="relative">
			<button
				type="button"
				data-tour="wallet-topbar"
				aria-expanded={abierto}
				disabled={busy}
				onClick={() => {
					if (actors.length === 0 && !address) {
						onRun(() => connectRealWallet())
						return
					}
					setAbierto((prev) => !prev)
				}}
				className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-control border-0 bg-navegacion px-3 font-etiqueta text-xs font-normal text-texto-inverso transition-colors hover:bg-panel"
			>
				<span
					aria-hidden="true"
					className={`size-2 shrink-0 rounded-full ${address ? "bg-accion" : "bg-texto-inverso-suave"}`}
				/>
				<span className="max-w-[200px] truncate">{etiquetaBoton}</span>
			</button>

			{abierto && (
				<div
					role="dialog"
					aria-label="Selector de wallet Stellar"
					className="adenda-entrar absolute end-0 top-11 z-40 grid w-80 gap-3 border border-solid border-borde bg-superficie p-4 text-texto shadow-lg"
				>
					<div className="flex items-center justify-between gap-2">
						<span className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
							Wallet Stellar · Testnet
						</span>
						<span className="rounded-control bg-info-fondo px-2 py-0.5 font-etiqueta text-[10px] text-info-texto">
							{isTestnetKeyring
								? "Keyring rápido"
								: walletMode === "kit" && address
									? "Wallet real"
									: "Sin conectar"}
						</span>
					</div>

					{address && (
						<div className="grid gap-1 bg-fondo-niebla p-2.5">
							<span className="font-etiqueta text-[11px] break-all text-texto">
								{address}
							</span>
							{usdcBalance !== null && (
								<span className="font-etiqueta text-[11px] text-verde-ir">
									Saldo: {formatUsdc(usdcBalance)}
								</span>
							)}
						</div>
					)}

					{actors.length > 0 && (
						<div className="grid gap-1.5">
							<span className="font-etiqueta text-[10px] tracking-wider text-texto-secundario uppercase">
								Cuentas Testnet en 1 clic
							</span>
							<div className="grid max-h-52 gap-1 overflow-y-auto">
								{actors.map((actor) => {
									const activo =
										isTestnetKeyring && activeActor?.id === actor.id
									return (
										<button
											key={actor.id}
											type="button"
											onClick={() => {
												selectActor(actor.id)
												setAbierto(false)
											}}
											className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-control border-0 px-2.5 py-2 text-start text-xs transition-colors ${
												activo
													? "bg-navegacion text-texto-inverso"
													: "bg-fondo-niebla text-texto hover:bg-fondo"
											}`}
										>
											<span className="min-w-0 truncate font-medium">
												{actor.label}
											</span>
											<span
												className={`shrink-0 font-etiqueta text-[10px] ${
													activo
														? "text-accion"
														: "text-texto-secundario"
												}`}
											>
												{shortAddr(actor.publicKey)}
											</span>
										</button>
									)
								})}
							</div>
						</div>
					)}

					<div className="grid gap-2 border-0 border-t border-solid border-borde/60 pt-2.5">
						<button
							type="button"
							disabled={busy}
							className={`${botonPrimario} min-h-9 w-full text-xs`}
							onClick={() => {
								setAbierto(false)
								onRun(() => connectRealWallet())
							}}
						>
							Conectar Freighter / Varial
						</button>
						{address && (
							<button
								type="button"
								disabled={busy}
								className={`${botonSecundario} min-h-9 w-full text-xs`}
								onClick={() => {
									setAbierto(false)
									onRun(() => disconnect())
								}}
							>
								Desconectar wallet
							</button>
						)}
					</div>
				</div>
			)}
		</div>
	)
}

export function SelectorWalletInline({
	busy,
	onRun,
}: {
	busy: boolean
	onRun: (work: () => Promise<unknown>, notice?: string) => void
}) {
	const {
		actors,
		activeActor,
		isTestnetKeyring,
		selectActor,
		createTestnetActor,
	} = useWallet()
	const [creando, setCreando] = useState(false)

	if (actors.length === 0) return null

	return (
		<div className="grid gap-2 bg-fondo-niebla p-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<span className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
					Modo demo Testnet · 1 clic (sin popups)
				</span>
				<button
					type="button"
					disabled={busy || creando}
					className="cursor-pointer border-0 bg-transparent p-0 font-etiqueta text-[11px] text-verde-ir underline underline-offset-4 disabled:opacity-50"
					onClick={() => {
						setCreando(true)
						onRun(async () => {
							try {
								await createTestnetActor(
									`Demo ${actors.length + 1}`,
									"Cuenta Testnet",
								)
							} finally {
								setCreando(false)
							}
						}, "Nueva cuenta Testnet fondeada con Friendbot.")
					}}
				>
					{creando ? "Fondeando…" : "+ Nueva cuenta Friendbot"}
				</button>
			</div>
			<div className="flex flex-wrap gap-1.5">
				{actors.map((actor) => {
					const activo = isTestnetKeyring && activeActor?.id === actor.id
					return (
						<button
							key={actor.id}
							type="button"
							disabled={busy}
							onClick={() => selectActor(actor.id)}
							title={`${actor.label} (${actor.publicKey})`}
							className={`inline-flex cursor-pointer items-center gap-1.5 rounded-control border-0 px-2.5 py-1.5 text-xs transition-colors ${
								activo
									? "bg-navegacion font-medium text-texto-inverso"
									: "bg-superficie text-texto hover:bg-borde/40"
							}`}
						>
							<span
								aria-hidden="true"
								className={`size-1.5 rounded-full ${activo ? "bg-accion" : "bg-borde"}`}
							/>
							<span>{actor.label}</span>
						</button>
					)
				})}
			</div>
		</div>
	)
}
