import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
	botonPrimario,
	botonSecundario,
	campo,
	panel,
} from "../../styles/controles"
import { NuevoProyectoEmpresa } from "./AccesoEmpresa"
import { type Account, type RoomSummary, roomApi } from "./room-api"
import { ActionMessage, useRoomAction } from "./room-ui"
import {
	IndicadoresSalas,
	estadosProyecto as estados,
	TarjetaSala,
	useProyectosSala,
} from "./secciones/ProyectosSala"

const solicitudAprobada = "Solicitud aprobada"

export function MisProyectos({
	userId,
	empresa,
}: {
	userId: string
	empresa: boolean
}) {
	const queryClient = useQueryClient()
	const rooms = useProyectosSala(userId)
	const applications = useQuery({
		queryKey: ["business-applications", userId],
		queryFn: () =>
			roomApi<{ accounts: Account[] }>("/api/admin/business-accounts"),
		retry: false,
	})
	const operatorRooms = useQuery({
		queryKey: ["operator-bell-rooms", userId],
		queryFn: () =>
			roomApi<{ projects: RoomSummary[] }>("/api/admin/bell/rooms"),
		retry: false,
	})
	const action = useRoomAction()
	const solicitudes = applications.data?.accounts.filter(
		(item) => item.status === "pending" || item.status === "approved",
	)

	const [searchParams] = useSearchParams()
	const queryParam = searchParams.get("q") ?? ""
	const [prevQuery, setPrevQuery] = useState(queryParam)
	const [busqueda, setBusqueda] = useState(queryParam)
	if (queryParam !== prevQuery) {
		setPrevQuery(queryParam)
		setBusqueda(queryParam)
	}
	const [estado, setEstado] = useState("")
	const proyectos = rooms.data?.projects
	const texto = busqueda.trim().toLocaleLowerCase("es")
	const visibles = proyectos?.filter(
		(proyecto) =>
			proyecto.name.toLocaleLowerCase("es").includes(texto) &&
			(!estado || proyecto.status === estado),
	)

	return (
		<div className="grid gap-7">
			<header className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
				<div className="grid gap-1.5">
					<h1 className="m-0 font-marca text-[clamp(2.125rem,4vw,2.625rem)] leading-tight font-semibold tracking-tight">
						Mis proyectos
					</h1>
					<p className="m-0 text-sm leading-relaxed text-texto-secundario sm:text-base">
						Consulta tus proyectos propios y aquellos a los que te invitaron.
					</p>
				</div>
				{empresa ? (
					<div className="[&>button]:w-full sm:[&>button]:w-fit">
						<NuevoProyectoEmpresa userId={userId} />
					</div>
				) : (
					<Link to="/configuracion" className={`${botonSecundario} w-fit`}>
						Cuenta de empresa
					</Link>
				)}
			</header>
			<IndicadoresSalas proyectos={proyectos} />
			<section
				className="grid min-w-0 gap-4"
				aria-labelledby="titulo-lista-proyectos"
			>
				<header className="flex flex-wrap items-center justify-between gap-2 rounded-control border-s-4 border-accion bg-navegacion px-4 py-3.5 text-texto-inverso sm:px-5">
					<h2
						id="titulo-lista-proyectos"
						className="m-0 font-marca text-xl font-semibold sm:text-2xl"
					>
						Tus proyectos
					</h2>
					{visibles && (
						<span
							aria-live="polite"
							className="font-etiqueta text-xs text-texto-inverso-suave"
						>
							{visibles.length}
							{visibles.length !== proyectos?.length
								? ` de ${proyectos?.length}`
								: ""}{" "}
							{proyectos?.length === 1 && visibles.length === 1
								? "proyecto"
								: "proyectos"}
						</span>
					)}
				</header>
				<ActionMessage error={rooms.error?.message} />
				{rooms.isPending && (
					<p className="m-0 text-sm text-texto-secundario" role="status">
						Cargando proyectos…
					</p>
				)}
				{proyectos?.length === 0 && (
					<div className={`${panel} grid gap-2 border-dashed sm:p-6`}>
						<h3 className="m-0 font-marca text-lg font-semibold">
							Aún no tienes proyectos
						</h3>
						<p className="m-0 text-sm text-texto-secundario">
							Si te invitaron a un proyecto, abre el enlace de tu correo para
							unirte. Para crear uno, necesitas acceso como empresa.
						</p>
					</div>
				)}
				{Boolean(proyectos?.length) && (
					<div className="grid gap-4">
						<div className="grid gap-2 sm:grid-cols-[minmax(0,22rem)_auto] sm:justify-start">
							<label className="grid gap-1 text-sm">
								<span className="sr-only">Buscar proyectos</span>
								<input
									className={campo}
									type="search"
									placeholder="Buscar proyectos"
									value={busqueda}
									onChange={(evento) => setBusqueda(evento.target.value)}
								/>
							</label>
							<label className="grid gap-1 text-sm">
								<span className="sr-only">Estado del proyecto</span>
								<select
									className={campo}
									value={estado}
									onChange={(evento) => setEstado(evento.target.value)}
								>
									<option value="">Todos los estados</option>
									{Object.entries(estados).map(([valor, etiqueta]) => (
										<option key={valor} value={valor}>
											{etiqueta}
										</option>
									))}
								</select>
							</label>
						</div>
						{visibles?.length === 0 && (
							<p className="m-0 text-sm text-texto-secundario">
								Ningún proyecto coincide con los filtros.
							</p>
						)}
						<ul className="m-0 grid list-none gap-3 p-0 text-texto md:grid-cols-2">
							{visibles?.map((room) => (
								<li key={room.project_id} className="min-w-0">
									<TarjetaSala proyecto={room} />
								</li>
							))}
						</ul>
					</div>
				)}
			</section>
			{solicitudes && (
				<section
					aria-labelledby="titulo-solicitudes-empresa"
					className={`${panel} grid gap-4`}
				>
					<div className="flex flex-wrap items-center justify-between gap-2">
						<h2
							id="titulo-solicitudes-empresa"
							className="m-0 font-marca text-lg font-normal text-texto"
						>
							Solicitudes de empresa
						</h2>
						<span className="rounded-control bg-rosa-suave px-2.5 py-0.5 font-etiqueta text-[11px] text-texto uppercase">
							Operador
						</span>
					</div>
					<span className="sr-only" role="status">
						{action.notice === solicitudAprobada ? solicitudAprobada : ""}
					</span>
					<ActionMessage
						error={action.error}
						notice={
							action.notice === solicitudAprobada ? undefined : action.notice
						}
					/>
					{solicitudes.length === 0 && (
						<p className="m-0 text-sm text-texto-secundario">
							No hay solicitudes para mostrar.
						</p>
					)}
					{solicitudes.map((item) => (
						<div
							key={item.userId}
							className="flex flex-wrap items-center justify-between gap-3 border-0 border-t border-solid border-borde/60 pt-3"
						>
							<span
								className={`min-w-0 wrap-anywhere ${item.status === "approved" ? "text-texto-secundario" : ""}`}
							>
								{item.email}
							</span>
							{item.status === "approved" ? (
								<span className="inline-flex min-h-11 items-center rounded-control bg-superficie-menta px-4 py-2 text-sm font-medium text-exito-texto">
									{solicitudAprobada}
								</span>
							) : (
								<div className="flex flex-wrap gap-2">
									{(["approved", "rejected"] as const).map((status) => (
										<button
											className={
												status === "approved" ? botonPrimario : botonSecundario
											}
											key={status}
											type="button"
											disabled={action.busy}
											onClick={() =>
												void action.run(
													async () => {
														await roomApi(
															`/api/admin/business-accounts/${item.userId}`,
															{ status },
															"PATCH",
														)
														await applications.refetch()
														if (item.userId === userId)
															await queryClient.invalidateQueries({
																queryKey: ["mi-solicitud-empresa", userId],
															})
													},
													status === "approved"
														? solicitudAprobada
														: "Solicitud rechazada.",
												)
											}
										>
											{status === "approved" ? "Aprobar" : "Rechazar"}
										</button>
									))}
								</div>
							)}
						</div>
					))}
				</section>
			)}
			{operatorRooms.data && operatorRooms.data.projects.length > 0 && (
				<section className={`${panel} grid gap-3`}>
					<h2 className="m-0 font-marca text-lg font-normal text-texto">
						Depósitos Bell por revisar
					</h2>
					<ul className="m-0 grid list-none gap-2 p-0 text-sm">
						{operatorRooms.data.projects.map((room) => (
							<li key={room.project_id}>
								<Link to={`/rooms/${room.project_id}`}>{room.name}</Link>
								<span className="text-texto-secundario">
									{" "}
									· Proyecto Stellar {room.chain_project_id}
								</span>
							</li>
						))}
					</ul>
				</section>
			)}
		</div>
	)
}
