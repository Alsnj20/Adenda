import { useEffect, useState } from "react"

export interface TxLogEntry {
	id: string
	hash: string
	label: string
	timestamp: number
}

const listeners = new Set<() => void>()

function storageKey(projectId: string) {
	return `adenda:tx-log:${projectId}`
}

export function readRoomTxLog(projectId: string): TxLogEntry[] {
	try {
		const raw = sessionStorage.getItem(storageKey(projectId))
		if (!raw) return []
		const parsed = JSON.parse(raw)
		return Array.isArray(parsed) ? (parsed as TxLogEntry[]) : []
	} catch {
		return []
	}
}

export function appendRoomTxLog(
	projectId: string,
	hash: string | null | undefined,
	label: string,
) {
	if (!hash) return
	const current = readRoomTxLog(projectId)
	if (current.some((item) => item.hash === hash && item.label === label)) return
	const next: TxLogEntry[] = [
		{
			id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
			hash,
			label,
			timestamp: Date.now(),
		},
		...current,
	].slice(0, 20)
	try {
		sessionStorage.setItem(storageKey(projectId), JSON.stringify(next))
	} catch {
		return
	}
	for (const listener of listeners) {
		listener()
	}
}

export function useRoomTxLog(projectId: string): TxLogEntry[] {
	const [entries, setEntries] = useState<TxLogEntry[]>(() =>
		readRoomTxLog(projectId),
	)

	useEffect(() => {
		setEntries(readRoomTxLog(projectId))
		const sync = () => setEntries(readRoomTxLog(projectId))
		listeners.add(sync)
		return () => {
			listeners.delete(sync)
		}
	}, [projectId])

	return entries
}
