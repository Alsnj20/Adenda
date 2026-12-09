import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { type EventsSummary, roomApi } from "./room-api"

const POLL_MS = 2000
const TOAST_MS = 4000

const INVALIDATION_KEYS = [
	["rooms"],
	["room"],
	["bell"],
	["room-finanzas"],
	["mi-solicitud-empresa"],
	["tesoreria-sala"],
] as const

export function useEventosSala(enabled: boolean) {
	const queryClient = useQueryClient()
	const versionRef = useRef<string | null>(null)
	const timerRef = useRef<number | null>(null)
	const [toastVisible, setToastVisible] = useState(false)

	useEffect(() => {
		if (!enabled) return
		let cancelled = false

		const triggerToast = () => {
			setToastVisible(true)
			if (timerRef.current !== null) {
				window.clearTimeout(timerRef.current)
			}
			timerRef.current = window.setTimeout(() => {
				setToastVisible(false)
				timerRef.current = null
			}, TOAST_MS)
		}

		const check = async () => {
			if (cancelled || document.hidden) return
			try {
				const data = await roomApi<EventsSummary>("/api/events/summary")
				if (cancelled || !data?.version) return
				if (versionRef.current === null) {
					versionRef.current = data.version
					return
				}
				if (versionRef.current !== data.version) {
					versionRef.current = data.version
					for (const queryKey of INVALIDATION_KEYS) {
						void queryClient.invalidateQueries({ queryKey })
					}
					triggerToast()
				}
			} catch {
				return
			}
		}

		void check()
		const intervalId = window.setInterval(() => {
			void check()
		}, POLL_MS)

		const onFocus = () => {
			void check()
		}
		const onVisibility = () => {
			if (!document.hidden) void check()
		}

		window.addEventListener("focus", onFocus)
		document.addEventListener("visibilitychange", onVisibility)

		return () => {
			cancelled = true
			window.clearInterval(intervalId)
			window.removeEventListener("focus", onFocus)
			document.removeEventListener("visibilitychange", onVisibility)
			if (timerRef.current !== null) {
				window.clearTimeout(timerRef.current)
			}
		}
	}, [enabled, queryClient])

	return {
		toastVisible,
		dismissToast: () => setToastVisible(false),
	}
}
