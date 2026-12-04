import type { IdPaso } from "./datosPasos"

export function EscenaPaso({ id }: { id: IdPaso }) {
	if (id === "conecta") {
		return (
			<div className="grid gap-3 border border-solid border-texto-inverso/10 bg-navegacion p-4">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<span className="inline-flex items-center gap-2 font-etiqueta text-[11px] text-texto-inverso">
						<span
							className="adenda-pulso-vivo size-2 bg-accion"
							aria-hidden="true"
						/>
						SEP-53 · Identidad verificada
					</span>
					<span className="bg-accion/15 px-2 py-0.5 font-etiqueta text-[10px] tracking-wider text-accion uppercase">
						Varial OK
					</span>
				</div>
				<div className="flex items-center justify-between gap-3 border-0 border-t border-solid border-texto-inverso/10 pt-2.5 font-etiqueta text-[11px] text-texto-inverso-suave">
					<span>WALLET</span>
					<span className="text-texto-inverso">GD7K···4X9M</span>
				</div>
			</div>
		)
	}

	if (id === "fondea") {
		return (
			<div className="grid gap-3 border border-solid border-texto-inverso/10 bg-navegacion p-4">
				<div className="flex items-center justify-between gap-2 font-etiqueta text-[11px]">
					<span className="text-texto-inverso-suave">BÓVEDA W(pid, aid)</span>
					<span className="text-aqua">100% RESPALDADO</span>
				</div>
				<div className="h-2 w-full bg-panel">
					<div className="adenda-barra-crece h-full w-full bg-aqua" />
				</div>
				<div className="flex items-center justify-between gap-2 font-etiqueta text-[10px] text-texto-inverso-suave">
					<span>Push + Claim en Stellar</span>
					<span className="text-texto-inverso">Sin intermediarios</span>
				</div>
			</div>
		)
	}

	if (id === "firma") {
		const firmantes = ["Cliente", "Eléctrico", "Obra civil", "Acabados"]
		return (
			<div className="grid gap-2.5 border border-solid border-texto-inverso/10 bg-navegacion p-4">
				<div className="flex items-center justify-between font-etiqueta text-[10px] tracking-wider text-texto-inverso-suave uppercase">
					<span>Firmas requeridas</span>
					<span className="text-rosa">4 / 4 OK</span>
				</div>
				<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
					{firmantes.map((rol, idx) => (
						<div
							key={rol}
							style={{ animationDelay: `${idx * 90}ms` }}
							className="adenda-entrar flex items-center justify-between gap-1.5 border border-solid border-rosa/40 bg-panel px-2.5 py-2 font-etiqueta text-[10px] text-texto-inverso"
						>
							<span className="truncate">{rol}</span>
							<span className="text-rosa" aria-hidden="true">
								✓
							</span>
						</div>
					))}
				</div>
			</div>
		)
	}

	const pagos = ["Proveedor A", "Proveedor B", "Proveedor C"]
	return (
		<div className="grid gap-3 border border-solid border-texto-inverso/10 bg-navegacion p-4">
			<div className="flex items-center justify-between gap-2 font-etiqueta text-[11px]">
				<span className="text-texto-inverso">release_batch()</span>
				<span className="inline-flex items-center gap-1.5 text-uva">
					<span
						className="adenda-pulso-vivo size-1.5 bg-uva"
						aria-hidden="true"
					/>
					1 transacción
				</span>
			</div>
			<div className="grid grid-cols-3 gap-2">
				{pagos.map((prov, idx) => (
					<div
						key={prov}
						style={{ animationDelay: `${idx * 100}ms` }}
						className="adenda-entrar flex items-center justify-between gap-1 border border-solid border-uva/40 bg-panel px-2.5 py-2 font-etiqueta text-[10px] text-texto-inverso"
					>
						<span className="truncate">{prov}</span>
						<span className="text-uva" aria-hidden="true">
							✓
						</span>
					</div>
				))}
			</div>
		</div>
	)
}
