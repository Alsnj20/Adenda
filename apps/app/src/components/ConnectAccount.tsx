import { stellarNetwork } from "@stellar-scaffold/app-lib"
import React, { useEffect, useRef, useState } from "react"
import { useNotification } from "../hooks/useNotification"
import { useWallet } from "../hooks/useWallet"
import { formatUsdc, shortAddr } from "../lib/adenda-format"
import FundAccountButton from "./FundAccountButton"
import NetworkPill from "./NetworkPill"
import { WalletButton } from "./WalletButton"

const ConnectAccount: React.FC = () => {
	const {
		actors,
		activeActor,
		selectActor,
		usdcBalance,
		createTestnetActor,
	} = useWallet()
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

	const currentActor = activeActor ?? actors[0]!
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
			className="connect-account"
			ref={containerRef}
			style={{ position: "relative", display: "flex", alignItems: "center", gap: "0.5rem" }}
		>
			<button
				type="button"
				onClick={() => setOpen((v) => !v)}
				aria-haspopup="listbox"
				aria-expanded={open}
				style={{
					display: "inline-flex",
					alignItems: "center",
					gap: "0.45rem",
					padding: "0.45rem 0.9rem",
					borderRadius: "999px",
					border: "1px solid #c7d2fe",
					background: "#eef2ff",
					color: "#1e1b4b",
					fontSize: "0.84rem",
					fontWeight: 600,
					cursor: "pointer",
					whiteSpace: "nowrap",
					boxShadow: "0 1px 2px rgba(79, 70, 229, 0.08)",
				}}
				title={`${currentActor.label} (${currentActor.publicKey}) — Haz clic para cambiar de usuario`}
			>
				<span aria-hidden="true">👤</span>
				<span>{currentActor.label}</span>
				<span style={{ opacity: 0.55, fontWeight: 500 }}>·</span>
				<span style={{ color: "#4338ca", fontWeight: 700 }}>{formattedUsdc}</span>
				<span style={{ fontSize: "0.75rem", opacity: 0.75 }}>
					{open ? "▴" : "▾"}
				</span>
			</button>

			{open && (
				<div
					role="listbox"
					aria-label="Selector de usuario Testnet"
					style={{
						position: "absolute",
						top: "calc(100% + 6px)",
						right: 0,
						width: "340px",
						maxHeight: "440px",
						overflowY: "auto",
						background: "#ffffff",
						border: "1px solid #cbd5e1",
						borderRadius: "12px",
						boxShadow: "0 14px 36px rgba(15, 23, 42, 0.16)",
						zIndex: 200,
						padding: "0.5rem",
						display: "flex",
						flexDirection: "column",
						gap: "0.25rem",
					}}
				>
					<div
						style={{
							padding: "0.35rem 0.55rem 0.45rem",
							borderBottom: "1px solid #e2e8f0",
							marginBottom: "0.25rem",
						}}
					>
						<div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#0f172a" }}>
							Cambiar de usuario (Stellar Testnet)
						</div>
						<div style={{ fontSize: "0.73rem", color: "#64748b" }}>
							Sin wallet externa: firma en 1 clic con cualquiera de los {actors.length} perfiles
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
								style={{
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
									gap: "0.5rem",
									width: "100%",
									textAlign: "left",
									padding: "0.48rem 0.6rem",
									borderRadius: "8px",
									border: isActive
										? "1px solid #818cf8"
										: "1px solid transparent",
									background: isActive ? "#eef2ff" : "transparent",
									color: "#0f172a",
									cursor: "pointer",
								}}
							>
								<div style={{ minWidth: 0 }}>
									<div
										style={{
											fontSize: "0.82rem",
											fontWeight: isActive ? 700 : 600,
											overflow: "hidden",
											textOverflow: "ellipsis",
											whiteSpace: "nowrap",
										}}
									>
										{actor.label}
									</div>
									<div
										style={{
											fontSize: "0.72rem",
											color: "#64748b",
											display: "flex",
											gap: "0.35rem",
											alignItems: "center",
										}}
									>
										<span>{actor.roleHint || actor.id}</span>
										<span>·</span>
										<span style={{ fontFamily: "monospace" }}>
											{shortAddr(actor.publicKey)}
										</span>
									</div>
								</div>
								{isActive && (
									<span
										style={{
											fontSize: "0.72rem",
											fontWeight: 700,
											color: "#4338ca",
											flexShrink: 0,
										}}
									>
										✓ Activo
									</span>
								)}
							</button>
						)
					})}

					<div
						style={{
							borderTop: "1px solid #e2e8f0",
							marginTop: "0.3rem",
							paddingTop: "0.4rem",
						}}
					>
						<button
							type="button"
							onClick={() => void handleCreateAccount()}
							disabled={creating}
							style={{
								width: "100%",
								padding: "0.48rem 0.65rem",
								borderRadius: "8px",
								border: "1px dashed #94a3b8",
								background: "#f8fafc",
								color: "#334155",
								fontSize: "0.78rem",
								fontWeight: 600,
								cursor: creating ? "wait" : "pointer",
							}}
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
