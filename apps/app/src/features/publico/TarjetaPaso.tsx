import { PASOS_HISTORIA, type PasoHistoria } from "./datosPasos"
import { EscenaPaso } from "./EscenaPaso"

export function TarjetaPaso({
	actual,
	pasoActivo,
	onSeleccionarPaso,
	compacta = false,
}: {
	actual: PasoHistoria
	pasoActivo: number
	onSeleccionarPaso: (idx: number) => void
	compacta?: boolean
}) {
	const esPrimero = pasoActivo === 0
	const esUltimo = pasoActivo === PASOS_HISTORIA.length - 1

	return (
		<div
			key={actual.codigo}
			className={`adenda-entrar relative flex w-full flex-col justify-between overflow-hidden border border-solid border-texto-inverso/12 border-t-4 bg-panel ${actual.colorBorde} ${
				compacta
					? "gap-5 p-5"
					: "min-h-[26rem] gap-7 p-8 sm:p-10 lg:min-h-[30rem] lg:p-11"
			}`}
		>
			<span
				aria-hidden="true"
				className="pointer-events-none absolute -end-2 -top-6 font-marca text-[7rem] leading-none font-normal text-texto-inverso/[0.04] select-none sm:text-[8rem]"
			>
				0{actual.numero}
			</span>

			<div className="relative flex items-center justify-between gap-3">
				<span
					className={`px-2.5 py-1 font-etiqueta text-[11px] font-semibold tracking-[0.14em] uppercase ${actual.colorBadge}`}
				>
					{actual.codigo}
				</span>
				<span className="font-etiqueta text-xs text-texto-inverso-suave">
					PASO 0{actual.numero} / 04
				</span>
			</div>

			<div className="relative grid gap-2.5 sm:gap-3">
				<h3
					className={`m-0 font-marca leading-[1.08] font-semibold text-texto-inverso ${
						compacta
							? "text-xl sm:text-2xl"
							: "text-[clamp(1.85rem,2.8vw,2.65rem)]"
					}`}
				>
					{actual.tarjetaTitulo}
				</h3>
				<p
					className={`m-0 max-w-lg leading-relaxed text-texto-inverso-suave ${
						compacta ? "text-sm" : "text-base sm:text-lg"
					}`}
				>
					{actual.tarjetaSub}
				</p>
			</div>

			<div className="relative">
				<EscenaPaso id={actual.id} />
			</div>

			<div className="relative grid gap-4 sm:gap-5">
				<dl className="m-0 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-4">
					{actual.datos.map((d) => (
						<div
							key={d.clave}
							className={`grid gap-1 ${compacta ? "p-3.5" : "p-4 sm:p-5"} ${actual.colorFondo} text-accion-texto`}
						>
							<dt className="font-etiqueta text-[10px] font-semibold tracking-[0.14em] text-accion-texto/75 uppercase">
								{d.clave}
							</dt>
							<dd className="m-0 font-etiqueta text-sm font-semibold text-accion-texto sm:text-[0.95rem]">
								{d.valor}
							</dd>
						</div>
					))}
				</dl>

				<div className="flex items-center justify-between gap-4">
					<div
						className="flex items-center gap-1.5"
						role="group"
						aria-label="Seleccionar paso"
					>
						{PASOS_HISTORIA.map((p, i) => (
							<button
								key={p.numero}
								type="button"
								onClick={() => onSeleccionarPaso(i)}
								aria-label={`Ir al paso ${p.numero}: ${p.titulo}`}
								aria-current={i === pasoActivo ? "step" : undefined}
								className="group flex cursor-pointer items-center border-0 bg-transparent px-0.5 py-2"
							>
								<span
									className={`block h-1.5 transition-all duration-300 ${
										i === pasoActivo
											? `w-12 sm:w-14 ${p.colorFondo}`
											: i < pasoActivo
												? "w-6 bg-verde-ir group-hover:bg-accion"
												: "w-6 bg-texto-inverso/20 group-hover:bg-texto-inverso/50"
									}`}
								/>
							</button>
						))}
					</div>

					<div className="flex items-center gap-2">
						<button
							type="button"
							disabled={esPrimero}
							onClick={() => onSeleccionarPaso(pasoActivo - 1)}
							aria-label="Paso anterior"
							className={`grid size-9 place-items-center border border-solid border-texto-inverso/20 bg-navegacion font-etiqueta text-sm text-texto-inverso transition-colors ${
								esPrimero
									? "cursor-not-allowed opacity-30"
									: "cursor-pointer hover:border-texto-inverso/60 hover:bg-texto-inverso/10"
							}`}
						>
							←
						</button>
						<button
							type="button"
							disabled={esUltimo}
							onClick={() => onSeleccionarPaso(pasoActivo + 1)}
							aria-label="Siguiente paso"
							className={`grid size-9 place-items-center border border-solid border-texto-inverso/20 bg-navegacion font-etiqueta text-sm text-texto-inverso transition-colors ${
								esUltimo
									? "cursor-not-allowed opacity-30"
									: "cursor-pointer hover:border-texto-inverso/60 hover:bg-texto-inverso/10"
							}`}
						>
							→
						</button>
					</div>
				</div>
			</div>
		</div>
	)
}
