import { type FormEvent, useState } from "react"
import { Link } from "react-router-dom"
import { useNotification } from "../../hooks/useNotification"
import { useWallet } from "../../hooks/useWallet"
import { formatUsdc, parseUsdc, shortAddr } from "../../lib/adenda-format"
import { campo, panel } from "../../styles/controles"
import { usePerspectiva } from "../perspectiva/usePerspectiva"

export function PanelRetiroOffRamp({
	rol,
	montoInicial = "1000",
}: {
	rol: "empresa" | "subcontratista"
	montoInicial?: string
}) {
	const { address, usdcBalance } = useWallet()
	const { destinos, registrarRetiroLocal } = usePerspectiva()
	const { addNotification } = useNotification()
	const [destinoId, setDestinoId] = useState(destinos[0]?.id ?? "")
	const [montoInput, setMontoInput] = useState(montoInicial)

	function manejarRetiro(evento: FormEvent<HTMLFormElement>) {
		evento.preventDefault()
		const destino = destinos.find((d) => d.id === destinoId) ?? destinos[0]
		if (!destino) {
			addNotification(
				"Configura primero un destino de retiro en Configuración.",
				"warning",
			)
			return
		}
		try {
			const stroops = parseUsdc(montoInput)
			if (stroops <= 0n) throw new Error("El monto debe ser mayor a 0.")
			registrarRetiroLocal({
				rol,
				destinoEtiqueta: `${destino.etiqueta} (${destino.detalle})`,
				montoStroops: stroops.toString(),
			})
			addNotification(
				`Solicitud local de retiro por ${formatUsdc(stroops)} registrada. Integración off-ramp/SEP-24 pendiente.`,
				"success",
			)
		} catch (err) {
			addNotification(
				err instanceof Error ? err.message : "Monto inválido.",
				"error",
			)
		}
	}

	return (
		<aside className={`${panel} grid h-fit gap-4`}>
			<div>
				<h2 className="m-0 font-marca text-lg font-bold">
					Retirar a banco / MoneyGram
				</h2>
				<p className="m-0 mt-1 text-xs text-texto-secundario">
					Registra la solicitud en tu historial local. El endpoint off-ramp /
					SEP-24 figura en <code>apps/ENDPOINTS_PENDIENTES.md</code>.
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

			<form className="grid gap-3" onSubmit={manejarRetiro}>
				<label className="grid gap-1 text-xs font-semibold">
					Destino
					<select
						className={campo}
						value={destinoId}
						onChange={(e) => setDestinoId(e.target.value)}
					>
						{destinos.map((dest) => (
							<option key={dest.id} value={dest.id}>
								{dest.etiqueta} · {dest.detalle}
							</option>
						))}
					</select>
				</label>

				<label className="grid gap-1 text-xs font-semibold">
					Monto (USDC)
					<input
						className={campo}
						inputMode="decimal"
						value={montoInput}
						onChange={(e) => setMontoInput(e.target.value)}
					/>
				</label>

				<button
					type="submit"
					className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-control border border-transparent bg-violeta px-4 py-2 text-sm font-medium text-texto-inverso hover:bg-violeta-texto"
				>
					Confirmar retiro
				</button>
				<Link
					to="/configuracion"
					className="text-center text-xs font-semibold text-texto-secundario no-underline hover:text-texto hover:underline"
				>
					Administrar destinos en Configuración →
				</Link>
			</form>
		</aside>
	)
}
