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
		isTestnetKeyring,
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

	if (!isTestnetKeyring || !activeActor) {
		return (
			<div className="connect-account">
				<NetworkPill />
				{stellarNetwork !== "PUBLIC" && <FundAccountButton />}
				<WalletButton />
			</div>
		)
	}

	const formattedUsdc =
		usdcBalance != null
			? `${formatUsdc(usdcBalance, { compact: true }).replace(/^\$/, "")} USDC`
			: "… USDC"

	const handleSelect = (id: string, label: string) => {
		selectActor(id)
		setOpen(false)
		addNotification(`Actor activo cambiado a ${label}.`, "primary")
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
			<NetworkPill />

			<button
				type="button"
				onClick={() => setOpen((v) => !v)}
				aria-haspopup="listbox"
				aria-expanded={open}
				style={{
					display: "inline-flex",
					alignItems: "center",
					gap: "0.5rem",
					padding: "0.42rem 0.78rem",
					borderRadius: "10px",
					border: "1px solid #c7d2fe",
					background: "#eef2ff",
					color: "#1e1b4b",
					fontSize: "0.82rem",
					fontWeight: 600,
					cursor: "pointer",
					whiteSpace: "nowrap",
				}}
				title={`${activeActor.label} (${activeActor.publicKey}) — Firma 1-clic Testnet`}
			>
				<span
					style={{
						width: "8px",
						height: "8px",
						borderRadius: "999px",
						background: "#16a34a",
						display: "inline-block",
						flexShrink: 0,
					}}
				/>
				<span>{activeActor.label}</span>
				<span style={{ opacity: 0.65, fontWeight: 500 }}>·</span>
				<span style={{ color: "#4338ca", fontWeight: 700 }}>{formattedUsdc}</span>
				<span
					style={{
						fontFamily: "monospace",
						fontSize: "0.74rem",
						opacity: 0.7,
					}}
				>
					({shortAddr(activeActor.publicKey)})
				</span>
				<span style={{ fontSize: "0.7rem", opacity: 0.7 }}>
					{open ? "▲" : "▼"}
				</span>
			</button>

			{open && (
				<div
					role="listbox"
					aria-label="Selector de actor Testnet 1-clic"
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
						<div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#0f172a" }}>
							Firma directa Testnet (1-clic · sin Freighter)
						</div>
						<div style={{ fontSize: "0.72rem", color: "#64748b" }}>
							Cambia de rol al instante entre los {actors.length} actores cargados
						</div>
					</div>

					{actors.map((actor) => {
						const isActive = actor.id === activeActor.id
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
