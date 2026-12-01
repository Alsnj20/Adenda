import { TransactionBuilder, rpc } from "@stellar-scaffold/app-lib/sdk"
import { useQueryClient } from "@tanstack/react-query"
import React, { useEffect, useMemo, useState } from "react"
import { amendmentQueryKey } from "../hooks/useAmendment"
import { bellWatcherQueryKey, useBellWatcher } from "../hooks/useBellWatcher"
import { dashboardQueryKey } from "../hooks/useDashboard"
import { useNotification } from "../hooks/useNotification"
import { useRole } from "../hooks/useRole"
import { useWallet } from "../hooks/useWallet"
import { buildBellPushTransferXdr, encodeMuxId } from "../lib/adenda-bell"
import {
	type Amendment,
	type Project,
	type ProjectDashboard,
	claimPushDeposit,
	getAdendaConfig,
	signAmendment,
} from "../lib/adenda-client"
import { parseAdendaError } from "../lib/adenda-errors"
import {
	USDC_SCALE,
	formatUsdc,
	parseUsdc,
	shortAddr,
} from "../lib/adenda-format"
import { getNodeMeta } from "../lib/adenda-meta"
import styles from "./amendment.module.css"

export interface SignFundPanelProps {
	projectId: bigint
	amendmentId: bigint
	project: Project
	dashboard: ProjectDashboard
	amendment: Amendment
	muxedAddress: string
	onMutated: () => void
}

function stroopsToInput(stroops: bigint): string {
	if (stroops <= 0n) return ""
	const whole = stroops / USDC_SCALE
	const rem = stroops % USDC_SCALE
	if (rem === 0n) return whole.toString()
	const frac = rem.toString().padStart(7, "0").replace(/0+$/, "")
	return `${whole.toString()}.${frac}`
}

async function submitSignedXdr(
	signedTxXdr: string,
	rpcUrl: string,
	networkPassphrase: string,
	allowHttp?: boolean,
): Promise<string> {
	const server = new rpc.Server(rpcUrl, { allowHttp: Boolean(allowHttp) })
	const tx = TransactionBuilder.fromXDR(signedTxXdr, networkPassphrase)
	const sendResp = await server.sendTransaction(tx)
	if (sendResp.status === "ERROR") {
		const parsed = parseAdendaError(sendResp.errorResult ?? sendResp)
		throw new Error(parsed.message)
	}

	const deadline = Date.now() + 30_000
	while (Date.now() < deadline) {
		const txResp = await server.getTransaction(sendResp.hash)
		if (txResp.status === rpc.Api.GetTransactionStatus.SUCCESS) {
			return sendResp.hash
		}
		if (txResp.status === rpc.Api.GetTransactionStatus.FAILED) {
			const parsed = parseAdendaError(txResp.resultXdr ?? txResp)
			throw new Error(parsed.message)
		}
		await new Promise((r) => setTimeout(r, 1500))
	}

	throw new Error(
		`Transacción enviada (${sendResp.hash}) pero agotó el tiempo de confirmación.`,
	)
}

export const SignFundPanel: React.FC<SignFundPanelProps> = ({
	projectId,
	amendmentId,
	project,
	dashboard,
	amendment,
	muxedAddress,
	onMutated,
}) => {
	const { address, signTransaction, updateBalances } = useWallet()
	const { canClaim } = useRole(project, dashboard.nodes)
	const { addNotification } = useNotification()
	const queryClient = useQueryClient()

	const {
		deposits,
		totalDetectedAmount,
		isFetching: isWatchingBell,
		refetch: refetchBell,
	} = useBellWatcher(projectId, amendmentId)

	const remainingFunding = useMemo(
		() =>
			amendment.required_funding > amendment.funded_so_far
				? amendment.required_funding - amendment.funded_so_far
				: 0n,
		[amendment.required_funding, amendment.funded_so_far],
	)

	const unallocatedVault = useMemo(() => {
		if (dashboard.unallocated_vault != null) {
			return dashboard.unallocated_vault
		}
		if (
			dashboard.vault_balance != null &&
			dashboard.vault_balance > dashboard.funded
		) {
			return dashboard.vault_balance - dashboard.funded
		}
		return 0n
	}, [dashboard.unallocated_vault, dashboard.vault_balance, dashboard.funded])

	const defaultClaimAmount = useMemo(() => {
		if (remainingFunding <= 0n) return 0n
		if (unallocatedVault > 0n) {
			return unallocatedVault < remainingFunding
				? unallocatedVault
				: remainingFunding
		}
		return remainingFunding
	}, [remainingFunding, unallocatedVault])

	const [pushAmountStr, setPushAmountStr] = useState(() =>
		stroopsToInput(remainingFunding),
	)
	const [claimAmountStr, setClaimAmountStr] = useState(() =>
		stroopsToInput(defaultClaimAmount),
	)

	const [isSigning, setIsSigning] = useState(false)
	const [isPushing, setIsPushing] = useState(false)
	const [isClaiming, setIsClaiming] = useState(false)
	const [copiedMux, setCopiedMux] = useState(false)
	const [justActivated, setJustActivated] = useState(false)
	const [lastPushTxHash, setLastPushTxHash] = useState<string | null>(null)
	const [actionError, setActionError] = useState<string | null>(null)

	// Keep default inputs synced when remaining / unallocated vault updates
	useEffect(() => {
		setPushAmountStr(stroopsToInput(remainingFunding))
	}, [remainingFunding])

	useEffect(() => {
		setClaimAmountStr(stroopsToInput(defaultClaimAmount))
	}, [defaultClaimAmount])

	const muxId = useMemo(() => {
		try {
			return encodeMuxId(projectId, amendmentId)
		} catch {
			return 0n
		}
	}, [projectId, amendmentId])

	const signedSet = useMemo(
		() => new Set(amendment.signatures),
		[amendment.signatures],
	)
	const requiredSet = useMemo(
		() => new Set(amendment.required_signers),
		[amendment.required_signers],
	)

	const canSign = Boolean(
		address &&
			!amendment.executed &&
			requiredSet.has(address) &&
			!signedSet.has(address),
	)

	const alreadySigned = Boolean(address && signedSet.has(address))

	// Unaffected payees (nodes whose payee is NOT in required_signers)
	const unaffectedPayees = useMemo(() => {
		const seen = new Set<string>()
		const list: Array<{ payee: string; label: string }> = []
		for (const n of dashboard.nodes) {
			if (n.status === "Cancelled") continue
			if (requiredSet.has(n.payee) || seen.has(n.payee)) continue
			seen.add(n.payee)
			const meta = getNodeMeta(projectId, n.id)
			list.push({
				payee: n.payee,
				label: meta?.title
					? `#${n.id.toString()} ${meta.title}`
					: `Nodo #${n.id.toString()}`,
			})
		}
		return list
	}, [dashboard.nodes, projectId, requiredSet])

	const describeSigner = (signerAddr: string): string => {
		if (signerAddr === project.funder) {
			return "Funder / Cliente"
		}
		const matchingNodes = dashboard.nodes.filter((n) => n.payee === signerAddr)
		if (matchingNodes.length > 0) {
			const labels = matchingNodes.map((n) => {
				const meta = getNodeMeta(projectId, n.id)
				return meta?.title
					? `#${n.id.toString()} ${meta.title}`
					: `#${n.id.toString()}`
			})
			return `Proveedor (${labels.join(", ")})`
		}
		return "Proveedor afectado"
	}

	const sigCount = amendment.signatures.length
	const reqSigCount = amendment.required_signers.length
	const sigPct =
		reqSigCount > 0 ? Math.min(100, Math.round((sigCount / reqSigCount) * 100)) : 100

	const fundingPct =
		amendment.required_funding > 0n
			? Number(
					(amendment.funded_so_far * 100n) / amendment.required_funding > 100n
						? 100n
						: (amendment.funded_so_far * 100n) / amendment.required_funding,
				)
			: 100

	const invalidateAll = async () => {
		await Promise.all([
			queryClient.invalidateQueries({
				queryKey: amendmentQueryKey(projectId, amendmentId),
			}),
			queryClient.invalidateQueries({
				queryKey: dashboardQueryKey(projectId),
			}),
			queryClient.invalidateQueries({
				queryKey: bellWatcherQueryKey(projectId, amendmentId),
			}),
		])
		onMutated()
	}

	const triggerActivationCelebration = (txHash?: string) => {
		setJustActivated(true)
		addNotification(
			`🎉 VersionActivated · Adenda #${amendmentId.toString()} ejecutada. El proyecto avanzó a v${(project.version + 1n).toString()}!`,
			"success",
			txHash ? { txHash } : undefined,
		)
	}

	const handleCopyMux = async () => {
		if (!muxedAddress) return
		try {
			await navigator.clipboard.writeText(muxedAddress)
			setCopiedMux(true)
			addNotification("Dirección Bell CAP-84 (W…) copiada al portapapeles.", "primary")
			setTimeout(() => setCopiedMux(false), 2000)
		} catch {
			addNotification("No se pudo copiar la dirección.", "error")
		}
	}

	const handleSign = async () => {
		if (!address || !canSign) return
		setActionError(null)
		setIsSigning(true)
		try {
			const { executed, txHash } = await signAmendment(
				{ publicKey: address, signTransaction },
				projectId,
				amendmentId,
				address,
			)
			if (executed) {
				triggerActivationCelebration(txHash)
			} else {
				addNotification(
					"Firma registrada on-chain. Esperando el resto de firmas o fondeo.",
					"success",
					{ txHash },
				)
			}
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			const parsed = parseAdendaError(err)
			setActionError(parsed.message)
			addNotification(parsed.message, "error")
		} finally {
			setIsSigning(false)
		}
	}

	const handlePushDeposit = async () => {
		if (!address) {
			addNotification("Conecta tu wallet (Cliente / Funder) para enviar USDC.", "warning")
			return
		}
		if (!muxedAddress) {
			setActionError("Dirección muxed W… no disponible. Verifica PUBLIC_ADENDA_CONTRACT_ID.")
			return
		}

		setActionError(null)
		let amount: bigint
		try {
			amount = parseUsdc(pushAmountStr)
			if (amount <= 0n) {
				throw new Error("El monto a enviar debe ser mayor a 0.")
			}
		} catch (err) {
			setActionError(err instanceof Error ? err.message : String(err))
			return
		}

		setIsPushing(true)
		try {
			const cfg = getAdendaConfig()
			const xdrStr = await buildBellPushTransferXdr({
				rpcUrl: cfg.rpcUrl,
				networkPassphrase: cfg.networkPassphrase,
				usdcContractId: cfg.usdcContractId,
				fromAddress: address,
				muxedContractAddress: muxedAddress,
				amount,
				allowHttp: cfg.allowHttp,
			})

			const { signedTxXdr } = await signTransaction(xdrStr, {
				networkPassphrase: cfg.networkPassphrase,
				address,
			})

			const txHash = await submitSignedXdr(
				signedTxXdr,
				cfg.rpcUrl,
				cfg.networkPassphrase,
				cfg.allowHttp,
			)

			setLastPushTxHash(txHash)
			addNotification(
				`Push CAP-84 enviado (${formatUsdc(amount)} a W…). Ahora el Operador Bell puede reclamar el depósito.`,
				"success",
				{ txHash },
			)
			await refetchBell()
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			const parsed = parseAdendaError(err)
			setActionError(parsed.message)
			addNotification(parsed.message, "error")
		} finally {
			setIsPushing(false)
		}
	}

	const handleClaimPush = async () => {
		if (!address) {
			addNotification("Conecta la wallet del Admin para reclamar el depósito.", "warning")
			return
		}

		setActionError(null)
		let amount: bigint
		try {
			amount = parseUsdc(claimAmountStr)
			if (amount <= 0n) {
				throw new Error("El monto a reclamar debe ser mayor a 0.")
			}
		} catch (err) {
			setActionError(err instanceof Error ? err.message : String(err))
			return
		}

		setIsClaiming(true)
		try {
			const { executed, txHash } = await claimPushDeposit(
				{ publicKey: address, signTransaction },
				projectId,
				amendmentId,
				amount,
			)

			if (executed) {
				triggerActivationCelebration(txHash)
			} else {
				addNotification(
					`Depósito Push reclamado (${formatUsdc(amount)}).`,
					"success",
					{ txHash },
				)
			}
			await invalidateAll()
			void updateBalances()
		} catch (err) {
			const parsed = parseAdendaError(err)
			setActionError(parsed.message)
			addNotification(parsed.message, "error")
		} finally {
			setIsClaiming(false)
		}
	}

	return (
		<div className={styles.panelStack}>
			{/* Celebratory VersionActivated banner */}
			{(justActivated || amendment.executed) && (
				<div className={styles.celebrationBanner} role="status">
					<div className={styles.confettiDots} aria-hidden="true" />
					<div>
						<h3 className={styles.celebrationTitle}>
							🎉 {justActivated ? "¡VersionActivated!" : "Adenda Ejecutada"} ·
							Proyecto en v{project.version.toString()}
						</h3>
						<p className={styles.celebrationSubtitle}>
							Todas las firmas requeridas y el fondeo CAP-84 fueron completados.
							Los entregables del proyecto ya reflejan la nueva versión on-chain.
						</p>
					</div>
				</div>
			)}

			{actionError && (
				<div className={styles.errorBox} role="alert">
					<span>{actionError}</span>
				</div>
			)}

			<div className={styles.panelGrid}>
				{/* ── Signatures Section ─────────────────────────────────────────────── */}
				<section className={styles.panelCard}>
					<div className={styles.cardHeader}>
						<h3 className={styles.cardTitle}>1. Firmas Requeridas</h3>
						<span
							className={`${styles.counterPill} ${sigCount >= reqSigCount && reqSigCount > 0 ? styles.counterPillDone : ""}`}
						>
							{sigCount} / {reqSigCount} firmadas
						</span>
					</div>

					<div className={styles.progressTrack} aria-label="Progreso de firmas">
						<div
							className={`${styles.progressFill} ${sigPct === 100 ? styles.progressFillSuccess : ""}`}
							style={{ width: `${sigPct}%` }}
						/>
					</div>

					<div className={styles.signerList}>
						{amendment.required_signers.map((signerAddr) => {
							const isSigned = signedSet.has(signerAddr)
							const isMe = address === signerAddr
							return (
								<div
									key={signerAddr}
									className={`${styles.signerChip} ${isSigned ? styles.signerChipSigned : styles.signerChipPending}`}
								>
									<div className={styles.signerLeft}>
										<span className={styles.signerRole}>
											{describeSigner(signerAddr)}
											{isMe && <span className={styles.youBadge}>Tú</span>}
										</span>
										<span className={styles.signerAddr}>
											{shortAddr(signerAddr)}
										</span>
									</div>
									<span
										className={`${styles.signerStatus} ${isSigned ? styles.signerStatusSigned : styles.signerStatusPending}`}
									>
										{isSigned ? "✅ Firmado" : "⏳ Pendiente"}
									</span>
								</div>
							)
						})}
					</div>

					{unaffectedPayees.length > 0 && (
						<div className={styles.infoNote}>
							<strong>Firma selectiva:</strong> Proveedores no afectados (
							{unaffectedPayees.map((u) => u.label).join(", ")}) no figuran en{" "}
							<code>required_signers</code> y no necesitan firmar esta adenda.
						</div>
					)}

					<div className={styles.btnRow}>
						<button
							type="button"
							className={styles.btnPrimary}
							onClick={() => void handleSign()}
							disabled={!canSign || isSigning}
						>
							{isSigning
								? "Firmando en Stellar…"
								: amendment.executed
									? "Adenda ya ejecutada"
									: alreadySigned
										? "Ya firmaste esta adenda ✅"
										: "Firmar Adenda"}
						</button>

						{!address && !amendment.executed && (
							<span className={styles.sectionHint}>
								Conecta tu wallet para firmar.
							</span>
						)}
						{address &&
							!amendment.executed &&
							!requiredSet.has(address) && (
								<span className={styles.sectionHint}>
									Tu wallet conectada ({shortAddr(address)}) no es firmante
									requerido.
								</span>
							)}
					</div>
				</section>

				{/* ── Bell CAP-84 W… Push+Claim Funding Section ──────────────────────── */}
				<section className={styles.bellCard}>
					<div className={styles.cardHeader}>
						<h3 className={styles.cardTitle}>
							2. Fondeo Bell CAP-84 (Push + Claim)
						</h3>
						<span
							className={`${styles.counterPill} ${remainingFunding === 0n ? styles.counterPillDone : ""}`}
						>
							{formatUsdc(amendment.funded_so_far, { compact: true })} /{" "}
							{formatUsdc(amendment.required_funding, { compact: true })}
						</span>
					</div>

					<div className={styles.progressTrack} aria-label="Progreso de fondeo">
						<div
							className={`${styles.progressFill} ${fundingPct === 100 ? styles.progressFillSuccess : ""}`}
							style={{ width: `${fundingPct}%` }}
						/>
					</div>

					<div className={styles.sectionHint}>
						{remainingFunding > 0n ? (
							<>
								Restante por fondear:{" "}
								<strong>{formatUsdc(remainingFunding)}</strong>
							</>
						) : (
							<strong>✅ Fondeo cubierto al 100%.</strong>
						)}
					</div>

					{/* Derived CAP-84 W… Address Box */}
					<div className={styles.muxBox}>
						<div className={styles.muxHeader}>
							<span style={{ fontSize: "0.8rem", fontWeight: 700 }}>
								Dirección Muxed CAP-84 (W…)
							</span>
							<span className={styles.muxBadge}>
								mux_id = (pid &lt;&lt; 32) | aid = {muxId.toString()}
							</span>
						</div>

						<div className={styles.muxAddressRow}>
							<span className={styles.muxAddress}>
								{muxedAddress || "No configurada (revisa PUBLIC_ADENDA_CONTRACT_ID)"}
							</span>
							<button
								type="button"
								className={styles.copyBtnDark}
								onClick={() => void handleCopyMux()}
								disabled={!muxedAddress}
							>
								{copiedMux ? "Copiada ✓" : "Copiar W…"}
							</button>
						</div>

						<p className={styles.muxExplain}>
							<strong>Stellar Protocol 30 (Bell · CAP-84):</strong> Esta dirección{" "}
							<code>W…</code> codifica el contrato y el <code>mux_id</code> de
							esta adenda. Cualquier wallet puede hacer un <code>transfer</code>{" "}
							USDC directo (Push) sin invocar el contrato, emitiendo{" "}
							<code>to_muxed_id</code> para atribución determinística.
						</p>
					</div>

					{/* Step A: Push Deposit */}
					<div className={styles.stepBox}>
						<div className={styles.stepHeader}>
							<h4 className={styles.stepTitle}>
								<span className={styles.stepBadge}>A</span>
								Enviar USDC a W… (Push CAP-84)
							</h4>
						</div>

						<div className={styles.inlineForm}>
							<input
								type="text"
								inputMode="decimal"
								className={styles.inlineInput}
								value={pushAmountStr}
								onChange={(e) => setPushAmountStr(e.target.value)}
								placeholder="2000"
								disabled={isPushing || amendment.executed}
								aria-label="Monto USDC a enviar a W…"
							/>
							<button
								type="button"
								className={styles.btnPrimary}
								onClick={() => void handlePushDeposit()}
								disabled={
									isPushing ||
									amendment.executed ||
									!address ||
									!muxedAddress
								}
							>
								{isPushing
									? "Enviando Push…"
									: "Enviar USDC a W… (Push CAP-84)"}
							</button>
						</div>

						{lastPushTxHash && (
							<div className={styles.sectionHint}>
								Último Push enviado:{" "}
								<a
									className={styles.eventLink}
									href={`https://stellar.expert/explorer/testnet/tx/${lastPushTxHash}`}
									target="_blank"
									rel="noreferrer"
								>
									Ver tx {shortAddr(lastPushTxHash)} en stellar.expert ↗
								</a>
							</div>
						)}
					</div>

					{/* Step B: Live to_muxed_id Event Watcher */}
					<div className={styles.stepBox}>
						<div className={styles.stepHeader}>
							<h4 className={styles.stepTitle}>
								<span className={styles.stepBadge}>B</span>
								Eventos SAC <code>to_muxed_id</code> en vivo
							</h4>
							<span className={styles.sectionHint}>
								<span className={styles.liveDot} />{" "}
								{isWatchingBell ? "Consultando RPC…" : "Escuchando cada 6s"} ·{" "}
								<strong>{formatUsdc(totalDetectedAmount)}</strong> detectados
							</span>
						</div>

						{deposits.length === 0 ? (
							<div className={styles.emptyFeed}>
								Aún no se detectan transferencias USDC hacia{" "}
								<code>to_muxed_id = {muxId.toString()}</code> en los últimos
								ledgers.
							</div>
						) : (
							<div className={styles.eventFeed}>
								{deposits.map((dep) => (
									<div key={dep.id} className={styles.eventRow}>
										<div>
											<span className={styles.eventAmount}>
												+{formatUsdc(dep.amount)}
											</span>{" "}
											<span className={styles.eventMeta}>
												de {shortAddr(dep.from)} · Ledger #{dep.ledger}
											</span>
										</div>
										<a
											className={styles.eventLink}
											href={`https://stellar.expert/explorer/testnet/tx/${dep.txHash}`}
											target="_blank"
											rel="noreferrer"
										>
											stellar.expert ↗
										</a>
									</div>
								))}
							</div>
						)}
					</div>

					{/* Step C: Platform Admin Claim */}
					<div className={styles.stepBox}>
						<div className={styles.stepHeader}>
							<h4 className={styles.stepTitle}>
								<span className={styles.stepBadge}>C</span>
								Reclamar depósito Push (Operador Bell)
							</h4>
						</div>

						<div className={styles.vaultStatRow}>
							<span>Disponible sin asignar en bóveda (`unallocated_vault`):</span>
							<strong>{formatUsdc(unallocatedVault)}</strong>
						</div>

						<div className={styles.inlineForm}>
							<input
								type="text"
								inputMode="decimal"
								className={styles.inlineInput}
								value={claimAmountStr}
								onChange={(e) => setClaimAmountStr(e.target.value)}
								placeholder="2000"
								disabled={
									isClaiming ||
									amendment.executed ||
									remainingFunding === 0n
								}
								aria-label="Monto USDC a reclamar para la adenda"
							/>
							<button
								type="button"
								className={styles.btnSuccess}
								onClick={() => void handleClaimPush()}
								disabled={
									isClaiming ||
									amendment.executed ||
									remainingFunding === 0n ||
									!canClaim
								}
								title={
									!canClaim
										? "Cambia a PM / Operador Bell en el selector superior"
										: undefined
								}
							>
								{isClaiming
									? "Reclamando…"
									: "Reclamar depósito Push"}
							</button>
						</div>

						{!canClaim && !amendment.executed && (
							<span className={styles.sectionHint}>
								Cambia a <strong>PM / Operador Bell</strong> en el selector
								superior para ejecutar <code>claim_push_deposit</code>.
							</span>
						)}
					</div>
				</section>
			</div>
		</div>
	)
}
