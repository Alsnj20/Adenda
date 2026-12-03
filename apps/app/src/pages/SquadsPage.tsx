import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { FormularioContactoSquad } from "../features/empresa/FormularioContactoSquad"
import { extraerIntegrantesSquad } from "../features/perspectiva/modelo"
import { usePerspectiva } from "../features/perspectiva/usePerspectiva"
import { useProyectos } from "../features/proyectos/useProyectos"
import { useNotification } from "../hooks/useNotification"
import { useAllProjectsMeta } from "../hooks/useProjectMeta"
import { shortAddr } from "../lib/adenda-format"
import {
	botonPrimario,
	botonSecundario,
	campo,
	panel,
} from "../styles/controles"

export default function SquadsPage() {
	const { consulta } = useProyectos()
	const { getMeta } = useAllProjectsMeta()
	const { contactosSquad, agregarContactoSquad, eliminarContactoSquad } =
		usePerspectiva()
	const { addNotification } = useNotification()

	const [busqueda, setBusqueda] = useState("")
	const [filtroRol, setFiltroRol] = useState("")
	const [mostrarForm, setMostrarForm] = useState(false)

	const integrantes = useMemo(
		() =>
			extraerIntegrantesSquad(consulta.data?.proyectos ?? [], contactosSquad),
		[consulta.data?.proyectos, contactosSquad],
	)

	const visibles = integrantes.filter((item) => {
		const q = busqueda.trim().toLocaleLowerCase("es")
		const coincide =
			!q ||
			item.nombre.toLocaleLowerCase("es").includes(q) ||
			item.direccion.toLocaleLowerCase("es").includes(q)
		return coincide && (!filtroRol || item.rol === filtroRol)
	})

	async function copiar(dir: string) {
		try {
			await navigator.clipboard.writeText(dir)
			addNotification(`Dirección copiada (${shortAddr(dir)})`, "success")
		} catch {
			addNotification("No se pudo copiar la dirección.", "error")
		}
	}

	return (
		<div className="grid gap-6 text-texto">
			<header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
				<div>
					<span className="font-etiqueta text-xs font-semibold tracking-wider text-texto-secundario uppercase">
						Equipo y contactos
					</span>
					<h1 className="m-0 font-marca text-[clamp(1.85rem,3.5vw,2.5rem)] leading-tight font-medium">
						Squads
					</h1>
					<p className="m-0 mt-1 text-sm text-texto-secundario">
						Encargados, clientes y árbitros detectados en tus proyectos más
						contactos guardados localmente.
					</p>
				</div>
				<button
					type="button"
					className={`${botonPrimario} cursor-pointer`}
					onClick={() => setMostrarForm((v) => !v)}
				>
					{mostrarForm ? "Cerrar formulario" : "+ Añadir contacto"}
				</button>
			</header>

			{mostrarForm && (
				<FormularioContactoSquad
					onGuardar={(contacto) => {
						agregarContactoSquad(contacto)
						setMostrarForm(false)
					}}
				/>
			)}

			<div className="flex flex-wrap gap-2">
				<input
					type="search"
					className={`${campo} max-w-96 flex-[1_1_12rem]`}
					aria-label="Buscar por nombre o dirección"
					placeholder="Buscar por nombre o dirección…"
					value={busqueda}
					onChange={(e) => setBusqueda(e.target.value)}
				/>
				<select
					className={campo}
					aria-label="Filtrar por rol"
					value={filtroRol}
					onChange={(e) => setFiltroRol(e.target.value)}
				>
					<option value="">Todos los roles</option>
					<option value="Encargado">Encargado</option>
					<option value="Cliente">Cliente</option>
					<option value="Admin">Admin</option>
					<option value="Árbitro">Árbitro</option>
				</select>
			</div>

			{visibles.length === 0 ? (
				<p className={`${panel} m-0 text-sm text-texto-secundario`}>
					No hay integrantes que coincidan con el filtro actual.
				</p>
			) : (
				<div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
					{visibles.map((persona) => {
						const iniciales = persona.nombre
							.split(/\s+/)
							.slice(0, 2)
							.map((p) => p[0]?.toUpperCase() ?? "")
							.join("")
						return (
							<article
								key={`${persona.direccion}-${persona.rol}`}
								className={`${panel} flex flex-col justify-between gap-4`}
							>
								<div className="flex items-start justify-between gap-3">
									<div className="flex items-center gap-3">
										<span className="grid size-10 shrink-0 place-items-center rounded-control bg-navegacion font-etiqueta text-xs font-bold text-accion">
											{iniciales || "AD"}
										</span>
										<div className="min-w-0">
											<h2 className="m-0 truncate font-marca text-base font-bold">
												{persona.nombre}
											</h2>
											<p className="m-0 font-etiqueta text-xs text-texto-secundario">
												{shortAddr(persona.direccion)}
											</p>
										</div>
									</div>
									<span className="rounded-control border border-borde bg-fondo px-2 py-0.5 text-xs font-semibold text-texto-secundario">
										{persona.rol}
									</span>
								</div>

								<div className="text-xs text-texto-secundario">
									{persona.proyectos.length > 0 ? (
										<span>
											Proyectos:{" "}
											{persona.proyectos
												.map(
													(pid) => getMeta(pid)?.name || `#${pid.toString()}`,
												)
												.join(" · ")}
										</span>
									) : (
										<span>Contacto guardado localmente</span>
									)}
								</div>

								<div className="flex flex-wrap items-center gap-2">
									<button
										type="button"
										className={`${botonSecundario} cursor-pointer`}
										onClick={() => void copiar(persona.direccion)}
									>
										Copiar
									</button>
									<Link to="/setup" className={botonSecundario}>
										Usar en proyecto
									</Link>
									{persona.idLocal && (
										<button
											type="button"
											className="ml-auto cursor-pointer border-0 bg-transparent text-xs font-semibold text-riesgo-texto hover:underline"
											onClick={() => eliminarContactoSquad(persona.idLocal!)}
										>
											Quitar
										</button>
									)}
								</div>
							</article>
						)
					})}
				</div>
			)}
		</div>
	)
}
