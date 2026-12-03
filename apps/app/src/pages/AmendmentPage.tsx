import { type FC, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { SignFundPanel } from "../components/SignFundPanel"
import { TarjetaCambiosAdenda } from "../features/adendas/TarjetaCambiosAdenda"
import { useAmendment } from "../hooks/useAmendment"
import { useNotification } from "../hooks/useNotification"
import { useProjectMeta } from "../hooks/useProjectMeta"
import { parseAdendaError } from "../lib/adenda-errors"
import { botonSecundario, enlaceAccion, panel } from "../styles/controles"

function parseBigIntParam(val: string | undefined): bigint | undefined {
	if (!val || !/^\d+$/.test(val)) return undefined
	try {
		const n = BigInt(val)
		return n > 0n ? n : undefined
	} catch {
		return undefined
	}
}

export const AmendmentPage: FC = () => {
	const { pid, aid } = useParams<{ pid: string; aid: string }>()
	const { addNotification } = useNotification()
	const [copiedLink, setCopiedLink] = useState(false)

	const projectId = useMemo(() => parseBigIntParam(pid), [pid])
	const amendmentId = useMemo(() => parseBigIntParam(aid), [aid])

	const {
		amendment,
		project,
		dashboard,
		muxedAddress,
		isLoading,
		isError,
		error,
		refetch,
	} = useAmendment(projectId, amendmentId)

	const { projectMeta, getAmendment: getAmendmentMetaFromBundle } =
		useProjectMeta(projectId)

	const amendmentMeta = useMemo(
		() =>
			amendmentId != null ? getAmendmentMetaFromBundle(amendmentId) : null,
		[amendmentId, getAmendmentMetaFromBundle],
	)

	const handleCopyLink = async () => {
		try {
			await navigator.clipboard.writeText(window.location.href)
			setCopiedLink(true)
			addNotification("Enlace de la adenda copiado para compartir.", "primary")
			setTimeout(() => setCopiedLink(false), 2000)
		} catch {
			addNotification("No se pudo copiar el enlace.", "error")
		}
	}

	if (projectId == null || amendmentId == null) {
		return (
			<div className={`${panel} grid gap-4`}>
				<Link
					to="/proyectos"
					className={`${enlaceAccion} w-fit text-texto-secundario`}
				>
					<span aria-hidden="true">←</span> Volver a proyectos
				</Link>
				<div
					className="rounded-control border border-riesgo-texto/20 bg-riesgo-fondo p-4 text-sm font-medium text-riesgo-texto"
					role="alert"
				>
					Identificador de proyecto o adenda inválido en la URL.
				</div>
			</div>
		)
	}

	if (isLoading) {
		return (
			<div className={`${panel} grid gap-3 p-6`}>
				<Link
					to={`/p/${projectId.toString()}`}
					className={`${enlaceAccion} w-fit text-texto-secundario`}
				>
					<span aria-hidden="true">←</span> Volver al proyecto
				</Link>
				<p className="m-0 text-sm text-texto-secundario" role="status">
					Cargando Adenda #{amendmentId.toString()} del Proyecto #
					{projectId.toString()} desde Stellar…
				</p>
			</div>
		)
	}

	if (isError || !amendment || !project || !dashboard) {
		const errMsg = error
			? parseAdendaError(error).message
			: "No se pudo cargar la adenda solicitada."
		return (
			<div className={`${panel} grid gap-4`}>
				<Link
					to={`/p/${projectId.toString()}`}
					className={`${enlaceAccion} w-fit text-texto-secundario`}
				>
					<span aria-hidden="true">←</span> Volver al proyecto
				</Link>
				<div
					className="rounded-control border border-riesgo-texto/20 bg-riesgo-fondo p-4 text-sm font-medium text-riesgo-texto"
					role="alert"
				>
					{errMsg}
				</div>
				<div>
					<button
						type="button"
						className={`${botonSecundario} cursor-pointer`}
						onClick={() => void refetch()}
					>
						Reintentar
					</button>
				</div>
			</div>
		)
	}

	const title =
		amendmentMeta?.title ||
		`Adenda #${amendmentId.toString()} · Proyecto #${projectId.toString()}`
	const rationale =
		amendmentMeta?.rationale ||
		"Propuesta de modificación contractual registrada on-chain en Adenda."

	return (
		<div className="grid gap-6 text-texto">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Link
					to={`/p/${projectId.toString()}`}
					className={`${enlaceAccion} text-texto-secundario`}
				>
					<span aria-hidden="true">←</span> Volver al proyecto
				</Link>

				<div className="flex flex-wrap items-center gap-2">
					<span
						className={`rounded-control px-3 py-1 text-xs font-semibold ${
							amendment.executed
								? "bg-exito-fondo text-exito-texto"
								: "bg-revision-fondo text-revision-texto"
						}`}
					>
						{amendment.executed
							? `Ejecutada · v${project.version.toString()}`
							: "Pendiente"}
					</span>
					<button
						type="button"
						className={`${botonSecundario} cursor-pointer`}
						onClick={() => void handleCopyLink()}
					>
						{copiedLink ? "Enlace copiado ✓" : "Copiar enlace"}
					</button>
				</div>
			</div>

			<header className={`${panel} grid gap-2 md:p-6`}>
				<p className="m-0 font-etiqueta text-xs text-texto-secundario uppercase">
					{projectMeta?.name || `Proyecto #${projectId.toString()}`} · v
					{project.version.toString()}
				</p>
				<h1 className="m-0 font-marca text-[clamp(1.625rem,3vw,2.25rem)] leading-tight font-medium text-texto">
					{title}
				</h1>
				<p className="m-0 text-sm leading-relaxed text-texto-secundario">
					{rationale}
				</p>
			</header>

			<TarjetaCambiosAdenda
				projectId={projectId}
				dashboard={dashboard}
				amendment={amendment}
			/>

			<SignFundPanel
				projectId={projectId}
				amendmentId={amendmentId}
				project={project}
				dashboard={dashboard}
				amendment={amendment}
				muxedAddress={muxedAddress ?? ""}
				onMutated={() => void refetch()}
			/>
		</div>
	)
}
