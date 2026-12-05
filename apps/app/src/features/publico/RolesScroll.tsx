import { BloqueRevelar } from "./BloqueRevelar"
import { ROLES } from "./datosLanding"

export function RolesScroll() {
	return (
		<section
			id="roles"
			className="scroll-mt-16 bg-superficie-menta"
			aria-labelledby="titulo-roles"
		>
			<BloqueRevelar className="mx-auto grid w-full max-w-[1200px] gap-8 px-4 py-16 md:px-8 lg:gap-10 lg:py-20">
				<header className="flex items-end justify-between gap-4">
					<div className="grid gap-3">
						<span className="w-fit bg-rosa px-3 py-1 font-etiqueta text-[11px] font-semibold tracking-wider text-accion-texto uppercase">
							Quién eres
						</span>
						<h2
							id="titulo-roles"
							className="m-0 font-marca text-[clamp(2rem,1.2rem+2.5vw,3rem)] leading-[1.1] font-semibold text-texto"
						>
							¿Quieres contratar o ser subcontratado?
						</h2>
						<p className="m-0 max-w-xl text-sm text-texto-secundario sm:text-base">
							Cada rol ve lo suyo: el cliente asegura fondos, la empresa
							coordina y el proveedor cobra rápido al aprobar.
						</p>
					</div>
					<span
						aria-hidden="true"
						className="hidden font-marca text-[5rem] leading-none font-normal text-texto/8 select-none sm:block"
					>
						04
					</span>
				</header>

				<div className="grid gap-3">
					{ROLES.map((rol) => (
						<article
							key={rol.numero}
							className="grid min-w-0 gap-4 border border-borde bg-superficie px-4 py-5 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] md:items-center md:gap-6 md:py-6"
						>
							<div className="flex min-w-0 items-center gap-3 sm:gap-4">
								<span
									aria-hidden="true"
									className={`grid size-10 shrink-0 place-items-center font-etiqueta text-sm font-semibold ${rol.colorEtiqueta}`}
								>
									{rol.numero}
								</span>
								<h3 className="m-0 font-marca text-xl font-semibold text-texto sm:text-2xl">
									{rol.titulo}
								</h3>
							</div>
							<dl className="m-0 grid gap-2.5 border-t border-borde pt-4 sm:grid-cols-3 md:gap-0 md:border-t-0 md:pt-0">
								{rol.columnas.map((col) => (
									<div
										key={col.clave}
										className="grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-x-2 gap-y-1 sm:grid-cols-1 md:border-s md:border-borde md:ps-4 lg:ps-6"
									>
										<dt className="font-etiqueta text-[11px] tracking-wider text-texto uppercase">
											{col.clave}
										</dt>
										<dd className="m-0 text-sm leading-relaxed text-texto-secundario">
											{col.valor}
										</dd>
									</div>
								))}
							</dl>
						</article>
					))}
				</div>
			</BloqueRevelar>
		</section>
	)
}
