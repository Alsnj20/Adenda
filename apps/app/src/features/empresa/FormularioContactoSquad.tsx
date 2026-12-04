import { type FormEvent, useState } from "react"
import { useNotification } from "../../hooks/useNotification"
import { botonPrimario, campo, panel } from "../../styles/controles"
import type { ContactoSquadLocal } from "../perspectiva/modelo"

export function FormularioContactoSquad({
	onGuardar,
}: {
	onGuardar: (contacto: Omit<ContactoSquadLocal, "id">) => void
}) {
	const { addNotification } = useNotification()
	const [nombre, setNombre] = useState("")
	const [rol, setRol] = useState<ContactoSquadLocal["rol"]>("Encargado")
	const [direccion, setDireccion] = useState("")

	function enviar(evento: FormEvent<HTMLFormElement>) {
		evento.preventDefault()
		const n = nombre.trim()
		const d = direccion.trim()
		if (!n || !d) {
			addNotification("Completa nombre y dirección Stellar.", "warning")
			return
		}
		onGuardar({ nombre: n, rol, direccion: d })
		setNombre("")
		setDireccion("")
		addNotification(
			"Contacto guardado localmente (pendiente de endpoint /api/squads).",
			"success",
		)
	}

	return (
		<form
			onSubmit={enviar}
			className={`${panel} grid grid-cols-1 gap-3 md:grid-cols-4`}
		>
			<label className="grid gap-1 text-xs font-semibold">
				Nombre
				<input
					className={campo}
					required
					placeholder="Ej. Bruno · Cimentación"
					value={nombre}
					onChange={(e) => setNombre(e.target.value)}
				/>
			</label>
			<label className="grid gap-1 text-xs font-semibold">
				Rol
				<select
					className={campo}
					value={rol}
					onChange={(e) => setRol(e.target.value as ContactoSquadLocal["rol"])}
				>
					<option value="Encargado">Encargado</option>
					<option value="Cliente">Cliente</option>
					<option value="Admin">Admin</option>
					<option value="Árbitro">Árbitro</option>
				</select>
			</label>
			<label className="grid gap-1 text-xs font-semibold md:col-span-2">
				Dirección Stellar (G…)
				<input
					className={campo}
					required
					placeholder="G…"
					value={direccion}
					onChange={(e) => setDireccion(e.target.value)}
				/>
			</label>
			<div className="flex flex-wrap items-center justify-between gap-2 md:col-span-4">
				<span className="text-xs text-texto-secundario">
					Guardado local hasta definir <code>/api/squads</code>.
				</span>
				<button type="submit" className={`${botonPrimario} cursor-pointer`}>
					Guardar en directorio
				</button>
			</div>
		</form>
	)
}
