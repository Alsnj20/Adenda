import { type FormEvent, useCallback, useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { useNotification } from "../../hooks/useNotification"
import { useWallet } from "../../hooks/useWallet"
import { getApiBaseUrl } from "../../lib/adenda-api"
import { formatUsdc, parseUsdc, shortAddr } from "../../lib/adenda-format"
import { assertDemoNetworkAllowed } from "../../lib/testnet-signer"
import { campo, panel } from "../../styles/controles"

import type { DepositoDemo } from "./depositoDemo"
import {
	ETIQUETA_ESTADO_DEPOSITO,
	PASOS_DEPOSITO_DEMO,
	pasoActualDeEstadoDeposito,
} from "./depositoDemo"

async function leerError(res: Response): Promise<string> {
	try {
		const cuerpo = (await res.json()) as { error?: string }
		if (cuerpo?.error) return cuerpo.error
	} catch {
		// Respuesta no JSON.
	}
	return `El servidor respondió ${res.status}.`
}

export function DepositPanel({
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
	const [deposito, setDeposito] = useState<DepositoDemo | null>(null)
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
				const res = await fetch(`${getApiBaseUrl()}/api/deposits/${id}`, {
					credentials: "include",
				})
				if (!res.ok) {
					throw new Error(await leerError(res))
				}
				const cuerpo = (await res.json()) as { deposit: DepositoDemo }
				setDeposito(cuerpo.deposit)
				if (
					cuerpo.deposit.status === "complete" ||
					cuerpo.deposit.status === "failed"
				) {
					detenerSondeo()
					addNotification(
						cuerpo.deposit.status === "complete"
							? "Depósito demo completado según el anchor."
							: "El depósito demo terminó con fallo. Revisa el estado.",
						cuerpo.deposit.status === "complete" ? "success" : "error",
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

	const depositoId = deposito?.id
	const depositoEstado = deposito?.status
	useEffect(() => {
		if (
			!depositoId ||
			depositoEstado === "complete" ||
			depositoEstado === "failed"
		) {
			return
		}
		setConsultando(true)
		temporizador.current = window.setInterval(() => {
			void consultarEstado(depositoId)
		}, 5000)
		return () => {
			detenerSondeo()
		}
	}, [depositoId, depositoEstado, consultarEstado, detenerSondeo])

	useEffect(() => detenerSondeo, [detenerSondeo])

	function abrirVentanaAnchor() {
		if (deposito?.interactiveUrl) {
			window.open(deposito.interactiveUrl, "_blank", "noopener,noreferrer")
		}
	}

	async function manejarDepositoDemo(evento: FormEvent<HTMLFormElement>) {
		evento.preventDefault()
		if (!cuentaEfectiva) {
			addNotification(
				"Conecta tu wallet o escribe la cuenta Stellar destino.",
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
			const res = await fetch(`${getApiBaseUrl()}/api/deposits`, {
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
			const cuerpo = (await res.json()) as { deposit: DepositoDemo }
			setDeposito(cuerpo.deposit)
			addNotification(
				"Depósito demo iniciado. Completa el KYC en la ventana del anchor.",
				"success",
			)
			if (cuerpo.deposit.interactiveUrl) {
				window.open(
					cuerpo.deposit.interactiveUrl,
					"_blank",
					"noopener,noreferrer",
				)
			}
			void consultarEstado(cuerpo.deposit.id)
		} catch (err) {
			addNotification(
				err instanceof Error ? err.message : "No se pudo iniciar el depósito.",
				"error",
			)
		} finally {
			setEnviando(false)
		}
	}

	const pasoActual = deposito ? pasoActualDeEstadoDeposito(deposito.status) : 0

	return (
		<aside className={`${panel} grid h-fit gap-4`} id="deposito-anchor">
			<div>
				<h2 className="m-0 font-marca text-lg font-bold">
					Depositar fiat demo
				</h2>
				<p className="m-0 mt-1 text-xs text-texto-secundario">
					Flujo demo en testnet con el anchor de pruebas Stellar (SEP-24).
					Entrega USDC de prueba para probar el ciclo de retiro; el KYC y el
					origen fiat los gestiona el anchor.
				</p>
				<p className="mt-2 inline-block rounded-control bg-revision-fondo px-2 py-1 font-etiqueta text-[11px] font-semibold text-revision-texto uppercase">
					Flujo demo en testnet · sin dinero real
				</p>
			</div>

			<div className="rounded-control bg-navegacion p-3 text-texto-inverso">
				<span className="font-etiqueta text-[10px] tracking-wider text-texto-inverso-suave uppercase">
					Destino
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

			<form className="grid gap-3" onSubmit={manejarDepositoDemo}>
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
					Cuenta Stellar destino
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
					{enviando ? "Abriendo anchor…" : "Depositar fiat (demo)"}
				</button>
				<input type="hidden" name="rol" value={rol} />
			</form>

			{deposito && (
				<section aria-label="Estado del depósito demo" className="grid gap-2">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<strong className="text-sm">
							{ETIQUETA_ESTADO_DEPOSITO[deposito.status]}
							{consultando ? " · actualizando…" : ""}
						</strong>
						<span className="font-etiqueta text-xs text-texto-secundario">
							{formatUsdc(parseUsdc(deposito.amount), { compact: true })} ·{" "}
							{deposito.anchorDomain}
						</span>
					</div>
					<ol className="m-0 grid list-none gap-1.5 p-0">
						{PASOS_DEPOSITO_DEMO.map((paso, indice) => {
							const alcanzado = indice <= pasoActual
							const esFallo =
								deposito.status === "failed" && indice === pasoActual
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
										{esFallo ? "Depósito fallido" : paso.titulo}
									</strong>
									<span>{paso.descripcion}</span>
								</li>
							)
						})}
					</ol>
					{deposito.anchorTransactionId && (
						<p className="m-0 font-etiqueta text-[11px] text-texto-secundario">
							ID anchor: {deposito.anchorTransactionId}
						</p>
					)}
					<div className="flex flex-wrap gap-2">
						{deposito.interactiveUrl && (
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
							onClick={() => void consultarEstado(deposito.id)}
							className="cursor-pointer rounded-control border border-borde bg-fondo px-3 py-2 text-xs font-semibold text-texto hover:underline"
						>
							Actualizar estado ahora
						</button>
						{deposito.moreInfoUrl && (
							<a
								href={deposito.moreInfoUrl}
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
