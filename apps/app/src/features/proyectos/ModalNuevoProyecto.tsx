import { useRef, useState } from "react"
import { botonPrimario, botonSecundario, campo } from "../../styles/controles"

export function ModalNuevoProyecto({
	ocupado,
	error,
	alCrear,
}: {
	ocupado: boolean
	error?: string
	alCrear: (nombre: string) => void
}) {
	const modal = useRef<HTMLDialogElement>(null)
	const entrada = useRef<HTMLInputElement>(null)
	const [nombre, setNombre] = useState("")
	const [enviado, setEnviado] = useState(false)

	function abrir() {
		setEnviado(false)
		modal.current?.showModal()
		entrada.current?.focus()
	}

	return (
		<>
			<button
				type="button"
				onClick={abrir}
				className={`${botonPrimario} w-fit`}
			>
				<span aria-hidden="true">+</span> Nuevo proyecto
			</button>
			<dialog
				ref={modal}
				aria-labelledby="nuevo-proyecto-titulo"
				aria-describedby="nuevo-proyecto-descripcion"
				onCancel={(evento) => {
					if (ocupado) evento.preventDefault()
				}}
				className="fixed m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-panel border border-borde bg-superficie p-0 text-texto shadow-xl backdrop:bg-navegacion/60"
			>
				<header className="grid gap-2 border-b border-borde bg-superficie-menta p-5 sm:p-6">
					<h2
						id="nuevo-proyecto-titulo"
						className="m-0 font-marca text-2xl font-semibold"
					>
						Nuevo proyecto
					</h2>
					<p
						id="nuevo-proyecto-descripcion"
						className="m-0 text-sm text-texto-secundario"
					>
						Primero ponle nombre. Después podrás invitar al equipo y definir el
						alcance desde el borrador.
					</p>
				</header>
				<form
					className="grid gap-4 p-5 sm:p-6"
					onSubmit={(evento) => {
						evento.preventDefault()
						if (ocupado || !nombre.trim()) return
						setEnviado(true)
						alCrear(nombre.trim())
					}}
				>
					<label className="grid gap-1.5 text-sm font-semibold">
						Nombre del proyecto
						<input
							ref={entrada}
							className={`${campo} w-full`}
							value={nombre}
							onChange={(evento) => setNombre(evento.target.value)}
							maxLength={200}
							required
						/>
					</label>
					{enviado && error && (
						<p className="m-0 text-sm text-riesgo-texto" role="alert">
							{error}
						</p>
					)}
					<div className="flex flex-wrap justify-end gap-2 border-t border-borde pt-4">
						<button
							type="button"
							className={botonSecundario}
							disabled={ocupado}
							onClick={() => modal.current?.close()}
						>
							Cancelar
						</button>
						<button
							type="submit"
							className={botonPrimario}
							disabled={ocupado || !nombre.trim()}
						>
							{ocupado ? "Creando proyecto…" : "Crear proyecto"}
						</button>
					</div>
				</form>
			</dialog>
		</>
	)
}
