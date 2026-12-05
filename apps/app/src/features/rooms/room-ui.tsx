import { useState } from "react"

export const buttonClass =
	"min-h-10 cursor-pointer rounded-control border border-borde bg-accion px-3 py-1 text-accion-texto disabled:cursor-wait disabled:opacity-60"
export const fieldClass =
	"min-h-10 w-full rounded-control border border-borde bg-superficie p-2 text-texto"
export const cardClass =
	"grid gap-3 rounded-panel border border-borde bg-superficie p-4"

export function useRoomAction(refresh?: () => Promise<unknown>) {
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string>()
	const [notice, setNotice] = useState<string>()
	const run = async (work: () => Promise<unknown>, success?: string) => {
		setBusy(true)
		setError(undefined)
		setNotice(undefined)
		try {
			await work()
			await refresh?.()
			setNotice(success)
		} catch (error) {
			setError(error instanceof Error ? error.message : String(error))
		} finally {
			setBusy(false)
		}
	}
	return { busy, error, notice, run }
}

export function ActionMessage({
	error,
	notice,
}: {
	error?: string
	notice?: string
}) {
	if (error)
		return (
			<p
				role="alert"
				className="m-0 bg-riesgo-fondo px-4 py-3 text-sm text-riesgo-texto"
			>
				{error}
			</p>
		)
	if (notice)
		return (
			<p
				role="status"
				className="m-0 flex items-center gap-2.5 bg-navegacion px-4 py-3 font-etiqueta text-xs tracking-wide text-accion"
			>
				<span aria-hidden="true">✓</span>
				<span>{notice}</span>
			</p>
		)
	return null
}
