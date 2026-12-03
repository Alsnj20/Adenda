import { useState, type FormEvent } from "react"
import { Link, useNavigate } from "react-router-dom"
import {
	ESTADOS,
	estadoProyecto,
	rutaProyecto,
} from "../features/proyectos/modelo"
import { ResumenProyectos } from "../features/proyectos/ResumenProyectos"
import { TarjetaProyecto } from "../features/proyectos/TarjetaProyecto"
import { useProyectos } from "../features/proyectos/useProyectos"
import { useAllProjectsMeta } from "../hooks/useProjectMeta"
import {
	botonPrimario,
	botonSecundario,
	campo,
	panel,
} from "../styles/controles"

const ID_MAXIMO = (1n << 64n) - 1n

export default function Home() {
	const navegar = useNavigate()
	const [busqueda, setBusqueda] = useState("")
	const [estado, setEstado] = useState("")
	const [id, setId] = useState("")
	const [errorId, setErrorId] = useState("")
	const { consulta, configurado } = useProyectos()
	const { getMeta } = useAllProjectsMeta()
	const proyectos = consulta.data?.proyectos ?? []
	const nombreProyecto = (pid: bigint) =>
		getMeta(pid)?.name || `Proyecto #${pid}`
	const termino = busqueda.trim().toLocaleLowerCase("es")
	const visibles = proyectos.filter((item) => {
		const nombre = nombreProyecto(item.id).toLocaleLowerCase("es")
		const coincide =
			nombre.includes(termino) ||
			item.id.toString() === termino.replace(/^#/, "")
		return coincide && (!estado || estadoProyecto(item) === estado)
	})
	const ahora = BigInt(Math.floor(Date.now() / 1000))
	const mensaje = !configurado
		? "Configura PUBLIC_ADENDA_CONTRACT_ID para cargar los proyectos."
		: consulta.isLoading
			? "Cargando proyectos…"
			: consulta.isError && !consulta.data
				? "No se pudieron cargar los proyectos. Intenta actualizar."
				: !proyectos.length
					? "Aún no hay proyectos registrados."
					: !visibles.length
						? "Ningún proyecto coincide con la búsqueda."
						: undefined

	function abrirPorId(evento: FormEvent<HTMLFormElement>) {
		evento.preventDefault()
		const limpio = id.trim()
		const valor = /^\d+$/.test(limpio) ? BigInt(limpio) : 0n
		if (valor <= 0n || valor > ID_MAXIMO) {
			setErrorId("Ingresa un identificador de proyecto válido.")
			return
		}
		void navegar(rutaProyecto(valor))
	}

	return (
		<div className="grid gap-6 text-texto">
			<header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
				<div>
					<h1 className="m-0 font-marca text-[clamp(2.125rem,4vw,2.625rem)] leading-tight font-extrabold">
						Proyectos
					</h1>
					<p className="mt-2 mb-0 text-texto-secundario">
						Consulta avances, fondos y adendas de tus proyectos.
					</p>
				</div>
				<Link to="/setup" className={botonPrimario}>
					+ Nuevo proyecto
				</Link>
			</header>
			{Boolean(consulta.data?.omitidos) && (
				<p
					role="status"
					className="m-0 rounded-panel bg-revision-fondo p-3 text-sm text-revision-texto"
				>
					Algunos proyectos no pudieron cargarse. Los totales corresponden a los
					proyectos disponibles.
				</p>
			)}
			{consulta.isError && consulta.data && (
				<p role="status">
					La actualización falló. Se muestran los últimos datos disponibles.
				</p>
			)}
			{proyectos.length > 0 && (
				<ResumenProyectos
					proyectos={proyectos}
					nombreProyecto={nombreProyecto}
					ahora={ahora}
				/>
			)}
			<section className="grid gap-4" aria-labelledby="titulo-proyectos">
				<div className="flex items-center justify-between gap-3">
					<h2
						id="titulo-proyectos"
						className="m-0 font-marca text-2xl font-bold"
					>
						Tus proyectos
					</h2>
					{consulta.data && (
						<span className="shrink-0 text-sm text-texto-secundario">
							{visibles.length}{" "}
							{visibles.length === 1 ? "proyecto" : "proyectos"}
						</span>
					)}
				</div>
				<div className="flex flex-wrap gap-2">
					<input
						className={`${campo} max-w-96 flex-[1_1_10rem]`}
						type="search"
						aria-label="Buscar proyectos"
						placeholder="Buscar proyectos"
						value={busqueda}
						onChange={(evento) => setBusqueda(evento.target.value)}
					/>
					<select
						className={campo}
						aria-label="Filtrar por estado"
						value={estado}
						onChange={(evento) => setEstado(evento.target.value)}
					>
						<option value="">Todos los estados</option>
						{Object.entries(ESTADOS).map(([valor, etiqueta]) => (
							<option key={valor} value={valor}>
								{etiqueta}
							</option>
						))}
					</select>
					{configurado && (
						<button
							type="button"
							className={botonSecundario}
							disabled={consulta.isFetching}
							onClick={() => void consulta.refetch()}
						>
							{consulta.isFetching ? "Actualizando…" : "Actualizar"}
						</button>
					)}
				</div>
				{mensaje && (
					<p className={panel} role={consulta.isError ? "alert" : "status"}>
						{mensaje}
					</p>
				)}
				<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
					{visibles.map((item) => (
						<TarjetaProyecto
							key={item.id.toString()}
							item={item}
							nombre={nombreProyecto(item.id)}
							cliente={getMeta(item.id)?.client}
							ahora={ahora}
						/>
					))}
				</div>
				<details className="text-sm text-texto-secundario [&_summary]:w-fit [&_summary]:cursor-pointer [&_form]:mt-2">
					<summary className="min-h-11 py-3">Abrir proyecto por ID</summary>
					<form className="flex flex-wrap gap-2" onSubmit={abrirPorId}>
						<input
							className={campo}
							aria-label="ID de proyecto"
							inputMode="numeric"
							value={id}
							aria-invalid={Boolean(errorId)}
							aria-describedby={errorId ? "error-id-proyecto" : undefined}
							onChange={(evento) => {
								setId(evento.target.value)
								setErrorId("")
							}}
						/>
						<button className={botonSecundario} type="submit">
							Abrir
						</button>
					</form>
					{errorId && (
						<p id="error-id-proyecto" role="alert">
							{errorId}
						</p>
					)}
				</details>
			</section>
		</div>
	)
}
