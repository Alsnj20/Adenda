import { stellarNetwork } from "@stellar-scaffold/app-lib"
import { type FC, useEffect, useRef, useState } from "react"
import { useNotification } from "../hooks/useNotification"
import { useWallet } from "../hooks/useWallet"
import { formatUsdc, shortAddr } from "../lib/adenda-format"
import FundAccountButton from "./FundAccountButton"
import NetworkPill from "./NetworkPill"
import { WalletButton } from "./WalletButton"

const ConnectAccount: FC = () => {
	const { actors, activeActor, selectActor, usdcBalance, createTestnetActor } =
		useWallet()
	const { addNotification } = useNotification()
	const [open, setOpen] = useState(false)
	const [creating, setCreating] = useState(false)
	const containerRef = useRef<HTMLDivElement>(null)

	useEffect(() => {
		if (!open) return
		const handleOutside = (e: MouseEvent) => {
			if (
				containerRef.current &&
				!containerRef.current.contains(e.target as Node)
			) {
				setOpen(false)
			}
		}
		document.addEventListener("mousedown", handleOutside)
		return () => document.removeEventListener("mousedown", handleOutside)
	}, [open])

	if (actors.length === 0) {
		return (
			<div className="connect-account">
				<NetworkPill />
				{stellarNetwork !== "PUBLIC" && <FundAccountButton />}
				<WalletButton />
			</div>
		)
	}

	const currentActor = activeActor ?? actors[0]
	if (!currentActor) return null
	const formattedUsdc =
		usdcBalance != null
			? `${formatUsdc(usdcBalance, { compact: true })} USDC`
			: "… USDC"

	const handleSelect = (id: string, label: string) => {
		selectActor(id)
		setOpen(false)
		addNotification(`Ahora actúas como ${label}.`, "primary")
	}

	const handleCreateAccount = async () => {
		setCreating(true)
		try {
			const actor = await createTestnetActor(
				`Cuenta Testnet #${actors.length + 1}`,
				"Cuenta generada (Friendbot)",
			)
			setOpen(false)
			addNotification(
				`Cuenta Testnet creada y fondeada con Friendbot: ${shortAddr(actor.publicKey)}`,
				"success",
			)
		} catch (err) {
			addNotification(
				err instanceof Error ? err.message : "Error al crear cuenta Testnet.",
				"error",
			)
		} finally {
			setCreating(false)
		}
	}

	return (
		<div
			className="connect-account relative flex items-center gap-2"
			ref={containerRef}
		>
			<button
				type="button"
				onClick={() => setOpen((v) => !v)}
				aria-haspopup="listbox"
				aria-expanded={open}
				className="inline-flex min-h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-control border border-solid border-navegacion bg-navegacion px-3.5 py-2 font-etiqueta text-xs font-medium text-texto-inverso hover:bg-panel"
				title={`${currentActor.label} (${currentActor.publicKey}) — Haz clic para cambiar de usuario`}
			>
				<span
					className="inline-block size-2 rounded-full bg-accion"
					aria-hidden="true"
				/>
				<span>{currentActor.label}</span>
				<span className="opacity-50">·</span>
				<span className="text-accion">{formattedUsdc}</span>
				<span className="text-[10px] opacity-75">{open ? "▴" : "▾"}</span>
			</button>

			{open && (
				<div
					role="listbox"
					aria-label="Selector de usuario Testnet"
					className="absolute top-[calc(100%+6px)] right-0 z-[200] flex max-h-[440px] w-[340px] flex-col gap-1 overflow-y-auto rounded-panel border border-solid border-borde bg-superficie p-2 shadow-lg"
				>
					<div className="mb-1 border-0 border-b border-solid border-borde px-2 pb-2 pt-1">
						<div className="font-marca text-xs font-semibold text-texto">
							Cambiar de usuario (Stellar Testnet)
						</div>
						<div className="text-[11px] text-texto-secundario">
							Firma en 1 clic con cualquiera de los {actors.length} perfiles
						</div>
					</div>

					{actors.map((actor) => {
						const isActive = actor.id === currentActor.id
						return (
							<button
								key={actor.id}
								type="button"
								role="option"
								aria-selected={isActive}
								onClick={() => handleSelect(actor.id, actor.label)}
								className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-control border border-solid px-2.5 py-2 text-left text-texto ${
									isActive
										? "border-violeta bg-violeta-fondo"
										: "border-transparent bg-transparent hover:bg-fondo"
								}`}
							>
								<div className="min-w-0">
									<div className="truncate text-xs font-semibold">
										{actor.label}
									</div>
									<div className="flex items-center gap-1.5 text-[11px] text-texto-secundario">
										<span>{actor.roleHint || actor.id}</span>
										<span>·</span>
										<span className="font-etiqueta">
											{shortAddr(actor.publicKey)}
										</span>
									</div>
								</div>
								{isActive && (
									<span className="shrink-0 font-etiqueta text-[11px] font-medium text-violeta-texto">
										✓ Activo
									</span>
								)}
							</button>
						)
					})}

					<div className="mt-1 border-0 border-t border-solid border-borde pt-1.5">
						<button
							type="button"
							onClick={() => void handleCreateAccount()}
							disabled={creating}
							className="min-h-9 w-full cursor-pointer rounded-control border border-dashed border-borde bg-fondo px-2.5 py-1.5 text-xs font-medium text-texto hover:bg-superficie disabled:cursor-wait"
						>
							{creating
								? "Fondeando nueva cuenta en Friendbot…"
								: "+ Nueva cuenta Testnet (Friendbot)"}
						</button>
					</div>
				</div>
			)}
		</div>
	)
}

export default ConnectAccount
