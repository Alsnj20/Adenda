import { type ReactNode, useState } from "react"
import { Link } from "react-router-dom"
import { LogoAdenda } from "./LogoAdenda"

const enlaceNav =
	"flex min-h-10 items-center gap-3 rounded-control border-0 border-s-[3px] border-solid px-3 py-2 text-sm font-normal no-underline transition-colors hover:text-accion"
export const estadoNav = (activo: boolean) =>
	`${enlaceNav} ${activo ? "border-accion text-accion" : "border-transparent text-texto-inverso/90"}`

function Marca({
	destino,
	cerrar,
	colapsado = false,
}: {
	destino: string
	cerrar?: () => void
	colapsado?: boolean
}) {
	return (
		<Link
			to={destino}
			className="inline-flex items-center gap-2.5 font-marca text-xl font-normal text-texto-inverso no-underline"
			onClick={cerrar}
		>
			<LogoAdenda />
			{!colapsado && <span>Adenda</span>}
		</Link>
	)
}

export function MarcoAdenda({
	destinoMarca = "/",
	titulo,
	navegacion,
	cuenta,
	perfil,
	pie,
	children,
}: {
	destinoMarca?: string
	titulo: ReactNode
	navegacion: (cerrar?: () => void, colapsado?: boolean) => ReactNode
	cuenta: ReactNode
	perfil?: (colapsado?: boolean) => ReactNode
	pie?: ReactNode
	children: ReactNode
}) {
	const [menu, setMenu] = useState(false)
	const [colapsado, setColapsado] = useState(false)
	const cerrar = () => setMenu(false)

	return (
		<div
			className={`grid min-h-dvh grid-cols-[minmax(0,1fr)] bg-fondo-niebla font-app text-texto transition-[grid-template-columns] duration-150 ${
				colapsado
					? "lateral:grid-cols-[76px_minmax(0,1fr)]"
					: "lateral:grid-cols-[240px_minmax(0,1fr)]"
			} [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-foco`}
		>
			<a
				className="sr-only z-[301] rounded-control bg-superficie px-4 py-2 text-texto focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
				href="#contenido"
			>
				Saltar al contenido
			</a>

			<aside className="sticky top-0 hidden h-dvh flex-col justify-between overflow-y-auto bg-navegacion px-3.5 py-6 lateral:flex">
				<div className="grid gap-6">
					<div className="flex items-center justify-between gap-2 px-1">
						<Marca destino={destinoMarca} colapsado={colapsado} />
						<button
							type="button"
							aria-label={
								colapsado ? "Expandir navegación" : "Contraer navegación"
							}
							onClick={() => setColapsado((v) => !v)}
							className="inline-flex size-8 cursor-pointer items-center justify-center border-0 bg-transparent font-etiqueta text-sm text-texto-inverso-suave hover:text-texto-inverso"
						>
							{colapsado ? "»" : "«"}
						</button>
					</div>
					{navegacion(undefined, colapsado)}
				</div>

				{perfil && (
					<div className="mt-6 border-0 border-t border-solid border-texto-inverso/10 pt-4">
						{perfil(colapsado)}
					</div>
				)}
			</aside>

			<div className="flex min-w-0 flex-col">
				<header
					className="bg-fondo-niebla lateral:flex lateral:min-h-[68px] lateral:items-center lateral:justify-between lateral:gap-4 lateral:px-8 lateral:py-3"
					onKeyDown={(evento) => {
						if (evento.key === "Escape" && menu) {
							cerrar()
							evento.currentTarget
								.querySelector<HTMLButtonElement>(
									"[aria-controls='menu-adenda']",
								)
								?.focus()
						}
					}}
				>
					<div className="hidden min-w-0 items-center gap-4 text-sm font-normal text-texto-secundario lateral:flex">
						{titulo}
					</div>
					<div className="flex min-h-16 items-center justify-between bg-navegacion px-4 py-2 lateral:hidden">
						<Marca destino={destinoMarca} cerrar={cerrar} />
						<button
							type="button"
							className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-control border-0 bg-panel px-3 py-2 text-xs font-normal text-texto-inverso hover:bg-panel/80"
							aria-expanded={menu}
							aria-controls="menu-adenda"
							onClick={() => setMenu((abierto) => !abierto)}
						>
							<span aria-hidden="true" className="font-etiqueta text-sm">
								{menu ? "×" : "≡"}
							</span>
							<span>{menu ? "Cerrar" : "Menú"}</span>
						</button>
					</div>
					{menu && (
						<div
							id="menu-adenda"
							className="grid gap-4 border-0 border-t border-solid border-texto-inverso/10 bg-navegacion px-3 py-4 lateral:hidden"
						>
							{navegacion(cerrar, false)}
							{perfil && (
								<div className="border-0 border-t border-solid border-texto-inverso/10 pt-3">
									{perfil(false)}
								</div>
							)}
						</div>
					)}
					<div className="flex min-w-0 items-center justify-end gap-3 px-4 py-2.5 lateral:p-0 [&_.connect-account]:flex-wrap [&_[role=listbox]]:max-w-[calc(100vw-2rem)]">
						{cuenta}
					</div>
				</header>
				<main
					id="contenido"
					className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-8 md:px-8 lateral:pt-2"
					tabIndex={-1}
				>
					{children}
				</main>
				{pie && <footer className="p-4">{pie}</footer>}
			</div>
		</div>
	)
}
