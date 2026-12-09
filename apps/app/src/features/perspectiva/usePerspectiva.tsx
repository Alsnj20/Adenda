import {
	createContext,
	type ReactNode,
	use,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from "react"
import { useLocation } from "react-router-dom"
import {
	type ContactoSquadLocal,
	type DestinoRetiroLocal,
	detectarRolPorRuta,
	type PerfilLocal,
	type PreferenciasAvisos,
	type RolPerspectiva,
	type SolicitudRetiroLocal,
} from "./modelo"

const CLAVE_ROL = "adenda:perspectiva:rol"
const CLAVE_PERFIL = "adenda:perspectiva:perfil"
const CLAVE_DESTINOS = "adenda:perspectiva:destinos"
const CLAVE_SQUADS = "adenda:perspectiva:squads"
const CLAVE_AVISOS = "adenda:perspectiva:avisos"
const CLAVE_ARCHIVADOS = "adenda:perspectiva:archivados"
const CLAVE_RETIROS = "adenda:perspectiva:retiros"

const PERFIL_INICIAL: PerfilLocal = {
	nombre: "Equipo Adenda",
	correo: "",
	rolPredeterminado: "empresa",
}

const DESTINOS_INICIALES: DestinoRetiroLocal[] = [
	{
		id: "dest-bcp",
		etiqueta: "Cuenta bancaria principal",
		detalle: "BCP ****1234",
		tipo: "banco",
	},
	{
		id: "dest-mg",
		etiqueta: "Retiro en ventanilla",
		detalle: "MoneyGram · referencia manual",
		tipo: "moneygram",
	},
]

const AVISOS_INICIALES: PreferenciasAvisos = {
	depositos: true,
	cambios: true,
	recordatorios: true,
}

function leerJson<T>(clave: string, respaldo: T): T {
	try {
		const bruto = window.localStorage.getItem(clave)
		if (!bruto) return respaldo
		return JSON.parse(bruto) as T
	} catch {
		return respaldo
	}
}

function guardarJson<T>(clave: string, valor: T): void {
	try {
		window.localStorage.setItem(clave, JSON.stringify(valor))
	} catch {
		// Sin almacenamiento disponible.
	}
}

export interface PerspectivaContexto {
	rol: RolPerspectiva
	cambiarRol: (rol: RolPerspectiva) => void
	perfil: PerfilLocal
	guardarPerfil: (perfil: PerfilLocal) => void
	destinos: DestinoRetiroLocal[]
	agregarDestino: (destino: Omit<DestinoRetiroLocal, "id">) => void
	eliminarDestino: (id: string) => void
	contactosSquad: ContactoSquadLocal[]
	agregarContactoSquad: (contacto: Omit<ContactoSquadLocal, "id">) => void
	eliminarContactoSquad: (id: string) => void
	avisos: PreferenciasAvisos
	guardarAvisos: (avisos: PreferenciasAvisos) => void
	archivados: string[]
	alternarArchivado: (pid: string) => void
	retirosLocales: SolicitudRetiroLocal[]
	registrarRetiroLocal: (
		retiro: Omit<SolicitudRetiroLocal, "id" | "creadoEn">,
	) => void
}

const ContextoPerspectiva = createContext<PerspectivaContexto | null>(null)

export function PerspectivaProvider({ children }: { children: ReactNode }) {
	const ubicacion = useLocation()
	const [rol, setRol] = useState<RolPerspectiva>(() =>
		leerJson<RolPerspectiva>(CLAVE_ROL, "empresa"),
	)
	const [perfil, setPerfil] = useState<PerfilLocal>(() =>
		leerJson(CLAVE_PERFIL, PERFIL_INICIAL),
	)
	const [destinos, setDestinos] = useState<DestinoRetiroLocal[]>(() =>
		leerJson(CLAVE_DESTINOS, DESTINOS_INICIALES),
	)
	const [contactosSquad, setContactosSquad] = useState<ContactoSquadLocal[]>(
		() => leerJson(CLAVE_SQUADS, []),
	)
	const [avisos, setAvisos] = useState<PreferenciasAvisos>(() =>
		leerJson(CLAVE_AVISOS, AVISOS_INICIALES),
	)
	const [archivados, setArchivados] = useState<string[]>(() =>
		leerJson(CLAVE_ARCHIVADOS, []),
	)
	const [retirosLocales, setRetirosLocales] = useState<SolicitudRetiroLocal[]>(
		() => leerJson(CLAVE_RETIROS, []),
	)

	useEffect(() => {
		const detectado = detectarRolPorRuta(ubicacion.pathname)
		if (detectado && detectado !== rol) {
			setRol(detectado)
			guardarJson(CLAVE_ROL, detectado)
		}
	}, [ubicacion.pathname, rol])

	const cambiarRol = useCallback((nuevo: RolPerspectiva) => {
		setRol(nuevo)
		guardarJson(CLAVE_ROL, nuevo)
	}, [])

	const guardarPerfil = useCallback((nuevo: PerfilLocal) => {
		setPerfil(nuevo)
		guardarJson(CLAVE_PERFIL, nuevo)
	}, [])

	const agregarDestino = useCallback(
		(destino: Omit<DestinoRetiroLocal, "id">) => {
			setDestinos((prev) => {
				const siguiente = [...prev, { ...destino, id: `dest-${Date.now()}` }]
				guardarJson(CLAVE_DESTINOS, siguiente)
				return siguiente
			})
		},
		[],
	)

	const eliminarDestino = useCallback((id: string) => {
		setDestinos((prev) => {
			const siguiente = prev.filter((item) => item.id !== id)
			guardarJson(CLAVE_DESTINOS, siguiente)
			return siguiente
		})
	}, [])

	const agregarContactoSquad = useCallback(
		(contacto: Omit<ContactoSquadLocal, "id">) => {
			setContactosSquad((prev) => {
				const siguiente = [...prev, { ...contacto, id: `sq-${Date.now()}` }]
				guardarJson(CLAVE_SQUADS, siguiente)
				return siguiente
			})
		},
		[],
	)

	const eliminarContactoSquad = useCallback((id: string) => {
		setContactosSquad((prev) => {
			const siguiente = prev.filter((item) => item.id !== id)
			guardarJson(CLAVE_SQUADS, siguiente)
			return siguiente
		})
	}, [])

	const guardarAvisos = useCallback((nuevo: PreferenciasAvisos) => {
		setAvisos(nuevo)
		guardarJson(CLAVE_AVISOS, nuevo)
	}, [])

	const alternarArchivado = useCallback((pid: string) => {
		setArchivados((prev) => {
			const siguiente = prev.includes(pid)
				? prev.filter((item) => item !== pid)
				: [...prev, pid]
			guardarJson(CLAVE_ARCHIVADOS, siguiente)
			return siguiente
		})
	}, [])

	const registrarRetiroLocal = useCallback(
		(retiro: Omit<SolicitudRetiroLocal, "id" | "creadoEn">) => {
			setRetirosLocales((prev) => {
				const siguiente = [
					{
						...retiro,
						id: `ret-${Date.now()}`,
						creadoEn: new Date().toISOString(),
					},
					...prev,
				]
				guardarJson(CLAVE_RETIROS, siguiente)
				return siguiente
			})
		},
		[],
	)

	const valor = useMemo<PerspectivaContexto>(
		() => ({
			rol,
			cambiarRol,
			perfil,
			guardarPerfil,
			destinos,
			agregarDestino,
			eliminarDestino,
			contactosSquad,
			agregarContactoSquad,
			eliminarContactoSquad,
			avisos,
			guardarAvisos,
			archivados,
			alternarArchivado,
			retirosLocales,
			registrarRetiroLocal,
		}),
		[
			rol,
			cambiarRol,
			perfil,
			guardarPerfil,
			destinos,
			agregarDestino,
			eliminarDestino,
			contactosSquad,
			agregarContactoSquad,
			eliminarContactoSquad,
			avisos,
			guardarAvisos,
			archivados,
			alternarArchivado,
			retirosLocales,
			registrarRetiroLocal,
		],
	)

	return (
		<ContextoPerspectiva.Provider value={valor}>
			{children}
		</ContextoPerspectiva.Provider>
	)
}

export function usePerspectiva(): PerspectivaContexto {
	const ctx = use(ContextoPerspectiva)
	if (!ctx) {
		throw new Error("usePerspectiva debe usarse dentro de PerspectivaProvider")
	}
	return ctx
}
