import { type FormEvent, useCallback, useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { useNotification } from "../../hooks/useNotification"
import { useWallet } from "../../hooks/useWallet"
import { getApiBaseUrl } from "../../lib/adenda-api"
import { formatUsdc, parseUsdc, shortAddr } from "../../lib/adenda-format"
import { assertDemoNetworkAllowed } from "../../lib/testnet-signer"
import { campo, panel } from "../../styles/controles"

import type { RetiroDemo } from "./retiroDemo"
import {
	ETIQUETA_ESTADO_RETIRO,
	PASOS_RETIRO_DEMO,
	pasoActualDeEstado,
} from "./retiroDemo"

async function leerError(res: Response): Promise<string> {
	try {
		const cuerpo = (await res.json()) as { error?: unknown }
		if (typeof cuerpo.error === "string" && cuerpo.error.length > 0) {
			return cuerpo.error
		}
	} catch {
		// Respuesta no JSON.
	}
	return `El servidor respondió ${res.status}.`
}

export function PanelRetiroOffRamp({
	rol,
	montoInicial = "1000",
}: {
	rol: "empresa" | "subcontratista"
	montoInicial?: string
}) {
	const { address, usdcBalance, networkPassphrase } = useWallet()
	const { addNotification } = useNotification()
	const [montoInput, setMontoInput] = useState(montoInicial)
	const [cuentaInput, setCuentaInput] = useState("")
	const [retiro, setRetiro] = useState<RetiroDemo | null>(null)
	const [consultando, setConsultando] = useState(false)
	const [enviando, setEnviando] = useState(false)
	const temporizador = useRef<number | null>(null)

	const cuentaEfectiva = cuentaInput.trim() || address || ""

	const detenerSondeo = useCallback(() => {
		if (temporizador.current !== null) {
			window.clearInterval(temporizador.current)
			temporizador.current = null
		}
		setConsultando(false)
	}, [])

	const consultarEstado = useCallback(
		async (id: string) => {
			try {
				const res = await fetch(`${getApiBaseUrl()}/api/withdrawals/${id}`, {
					credentials: "include",
				})
				if (!res.ok) {
					throw new Error(await leerError(res))
				}
				const cuerpo = (await res.json()) as { withdrawal: RetiroDemo }
				setRetiro(cuerpo.withdrawal)
				if (
					cuerpo.withdrawal.status === "complete" ||
					cuerpo.withdrawal.status === "failed"
				) {
					detenerSondeo()
					addNotification(
						cuerpo.withdrawal.status === "complete"
							? "Retiro demo completado según el anchor."
							: "El retiro demo terminó con fallo. Revisa el estado.",
						cuerpo.withdrawal.status === "complete" ? "success" : "error",
					)
				}
			} catch (err) {
				detenerSondeo()
				addNotification(
					err instanceof Error
						? err.message
						: "No se pudo consultar el estado.",
					"error",
				)
			}
		},
		[addNotification, detenerSondeo],
	)

	const retiroId = retiro?.id
	const retiroEstado = retiro?.status
	useEffect(() => {
		if (!retiroId || retiroEstado === "complete" || retiroEstado === "failed") {
			return
		}
		setConsultando(true)
		temporizador.current = window.setInterval(() => {
			void consultarEstado(retiroId)
		}, 5000)
		return () => {
			detenerSondeo()
		}
	}, [retiroId, retiroEstado, consultarEstado, detenerSondeo])

	useEffect(() => detenerSondeo, [detenerSondeo])

	function abrirVentanaAnchor() {
		if (retiro?.interactiveUrl) {
			window.open(retiro.interactiveUrl, "_blank", "noopener,noreferrer")
		}
	}

	async function manejarRetiroDemo(evento: FormEvent<HTMLFormElement>) {
		evento.preventDefault()
		if (!cuentaEfectiva) {
			addNotification(
				"Conecta tu wallet o escribe la cuenta Stellar origen.",
				"warning",
			)
			return
		}
		try {
			assertDemoNetworkAllowed(
				networkPassphrase ?? "Test SDF Network ; September 2015",
			)
			const stroops = parseUsdc(montoInput)
			if (stroops <= 0n) throw new Error("El monto debe ser mayor a 0.")
		} catch (err) {
			addNotification(
				err instanceof Error ? err.message : "Monto inválido.",
				"error",
			)
			return
		}
		setEnviando(true)
		try {
			const res = await fetch(`${getApiBaseUrl()}/api/withdrawals`, {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					amount: montoInput.trim(),
					asset_code: "USDC",
					account: cuentaEfectiva,
				}),
			})
			if (!res.ok) {
				throw new Error(await leerError(res))
			}
			const cuerpo = (await res.json()) as { withdrawal: RetiroDemo }
			setRetiro(cuerpo.withdrawal)
			addNotification(
				"Retiro demo iniciado. Completa el KYC en la ventana del anchor.",
				"success",
			)
			if (cuerpo.withdrawal.interactiveUrl) {
				window.open(
					cuerpo.withdrawal.interactiveUrl,
					"_blank",
					"noopener,noreferrer",
				)
			}
			void consultarEstado(cuerpo.withdrawal.id)
		} catch (err) {
			addNotification(
				err instanceof Error ? err.message : "No se pudo iniciar el retiro.",
				"error",
			)
		} finally {
			setEnviando(false)
		}
	}

	const pasoActual = retiro ? pasoActualDeEstado(retiro.status) : 0

	return (
		<aside className={`${panel} grid h-fit gap-4`} id="retiro-anchor">
			<div>
				<h2 className="m-0 font-marca text-lg font-bold">
					Retirar a fiat (demo)
				</h2>
				<p className="m-0 mt-1 text-xs text-texto-secundario">
					Flujo demo en testnet con el anchor de pruebas Stellar (SEP-24). El
					KYC y el destino fiat los gestiona el anchor; los fondos se mueven
					solo entre tu wallet y el anchor.
				</p>
				<p className="mt-2 inline-block rounded-control bg-revision-fondo px-2 py-1 font-etiqueta text-[11px] font-semibold text-revision-texto uppercase">
					Flujo demo en testnet · sin dinero real
				</p>
			</div>

			<div className="rounded-control bg-navegacion p-3 text-texto-inverso">
				<span className="font-etiqueta text-[10px] tracking-wider text-texto-inverso-suave uppercase">
					Origen
				</span>
				<p className="m-0 mt-1 font-etiqueta text-xs">
					{address ? `Billetera ${shortAddr(address)}` : "Sin wallet"}
				</p>
				<p className="m-0 mt-1 font-marca text-lg font-medium text-accion">
					{usdcBalance != null
						? `${formatUsdc(usdcBalance, { compact: true })} USDC`
						: "Disponible según wallet"}
				</p>
			</div>

			<form className="grid gap-3" onSubmit={manejarRetiroDemo}>
				<label className="grid gap-1 text-xs font-semibold">
					Monto (USDC)
					<input
						className={campo}
						inputMode="decimal"
						value={montoInput}
						onChange={(e) => setMontoInput(e.target.value)}
					/>
				</label>

				<label className="grid gap-1 text-xs font-semibold">
					Cuenta Stellar origen
					<input
						className={campo}
						placeholder={address ?? "G…"}
						value={cuentaInput}
						onChange={(e) => setCuentaInput(e.target.value)}
					/>
				</label>

				<button
					type="submit"
					disabled={enviando}
					className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-control border border-transparent bg-violeta px-4 py-2 text-sm font-medium text-texto-inverso hover:bg-violeta-texto disabled:opacity-55"
				>
					{enviando ? "Abriendo anchor…" : "Retirar a fiat (demo)"}
				</button>
				<input type="hidden" name="rol" value={rol} />
			</form>

			{retiro && (
				<section aria-label="Estado del retiro demo" className="grid gap-2">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<strong className="text-sm">
							{ETIQUETA_ESTADO_RETIRO[retiro.status]}
							{consultando ? " · actualizando…" : ""}
						</strong>
						<span className="font-etiqueta text-xs text-texto-secundario">
							{formatUsdc(parseUsdc(retiro.amount), { compact: true })} ·{" "}
							{retiro.anchorDomain}
						</span>
					</div>
					<ol className="m-0 grid list-none gap-1.5 p-0">
						{PASOS_RETIRO_DEMO.map((paso, indice) => {
							const alcanzado = indice <= pasoActual
							const esFallo =
								retiro.status === "failed" && indice === pasoActual
							return (
								<li
									key={paso.clave}
									aria-current={indice === pasoActual ? "step" : undefined}
									className={`rounded-control border px-3 py-2 text-xs ${
										alcanzado
											? "border-exito-texto/25 bg-exito-fondo text-exito-texto"
											: "border-borde bg-fondo text-texto-secundario"
									}`}
								>
									<strong className="block text-[13px]">
										{alcanzado ? "✓ " : `${indice + 1}. `}
										{esFallo ? "Retiro fallido" : paso.titulo}
									</strong>
									<span>{paso.descripcion}</span>
								</li>
							)
						})}
					</ol>
					{retiro.anchorTransactionId && (
						<p className="m-0 font-etiqueta text-[11px] text-texto-secundario">
							ID anchor: {retiro.anchorTransactionId}
						</p>
					)}
					<div className="flex flex-wrap gap-2">
						{retiro.interactiveUrl && (
							<button
								type="button"
								onClick={abrirVentanaAnchor}
								className="cursor-pointer rounded-control border border-borde bg-fondo px-3 py-2 text-xs font-semibold text-texto hover:underline"
							>
								Reabrir ventana del anchor
							</button>
						)}
						<button
							type="button"
							onClick={() => void consultarEstado(retiro.id)}
							className="cursor-pointer rounded-control border border-borde bg-fondo px-3 py-2 text-xs font-semibold text-texto hover:underline"
						>
							Actualizar estado ahora
						</button>
						{retiro.moreInfoUrl && (
							<a
								href={retiro.moreInfoUrl}
								target="_blank"
								rel="noopener noreferrer"
								className="rounded-control border border-borde bg-fondo px-3 py-2 text-xs font-semibold text-texto no-underline hover:underline"
							>
								Ver en el anchor →
							</a>
						)}
					</div>
					<Link
						to="/configuracion"
						className="text-xs font-semibold text-texto-secundario no-underline hover:text-texto hover:underline"
					>
						Administrar destinos en Configuración →
					</Link>
				</section>
			)}
		</aside>
	)
}
