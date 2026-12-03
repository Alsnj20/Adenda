import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useMemo, useState } from "react"
import { amendmentQueryKey } from "../../hooks/useAmendment"
import { dashboardQueryKey } from "../../hooks/useDashboard"
import { useNotification } from "../../hooks/useNotification"
import { projectMetaQueryKey } from "../../hooks/useProjectMeta"
import { useWallet } from "../../hooks/useWallet"
import { saveAmendmentMetaApi } from "../../lib/adenda-api"
import {
	type AmendmentImpact,
	type NodeChange,
	type Project,
	type ProjectDashboard,
	createAmendment,
	previewImpact,
} from "../../lib/adenda-client"
import { parseAdendaError } from "../../lib/adenda-errors"
import { USDC_SCALE, parseUsdc } from "../../lib/adenda-format"
import { sha256Hex } from "../../lib/adenda-hash"
import { getNodeMeta } from "../../lib/adenda-meta"
import {
	type ExistingNodeDraft,
	type NewNodeDraft,
	SECONDS_PER_DAY,
	dateInputToUnix,
	makeDefaultDrafts,
	stroopsToInput,
	unixToDateInput,
} from "./modeloAsistente"

export type { ExistingNodeDraft, NewNodeDraft }

interface Params {
	projectId: bigint
	project: Project
	dashboard: ProjectDashboard
	isOpen: boolean
	onClose: () => void
	onCreated: (amendmentId: bigint) => void
}

export function useAsistenteAdenda({
	projectId,
	project,
	dashboard,
	isOpen,
	onClose,
	onCreated,
}: Params) {
	const { address, signTransaction } = useWallet()
	const { addNotification } = useNotification()
	const queryClient = useQueryClient()

	const editableNodes = useMemo(
		() =>
			dashboard.nodes.filter(
				(n) => n.status !== "Released" && n.status !== "Cancelled",
			),
		[dashboard.nodes],
	)

	const [title, setTitle] = useState("")
	const [rationale, setRationale] = useState("")
	const [existingDrafts, setExistingDrafts] = useState<
		Record<string, ExistingNodeDraft>
	>(() => makeDefaultDrafts(dashboard.nodes))
	const [newNodes, setNewNodes] = useState<NewNodeDraft[]>([])
	const [impact, setImpact] = useState<AmendmentImpact | null>(null)
	const [simulatedChanges, setSimulatedChanges] = useState<NodeChange[] | null>(
		null,
	)
	const [simError, setSimError] = useState<{
		code: number | null
		message: string
	} | null>(null)
	const [isSimulating, setIsSimulating] = useState(false)
	const [isSubmitting, setIsSubmitting] = useState(false)

	useEffect(() => {
		if (!isOpen) return
		setTitle("")
		setRationale("")
		setExistingDrafts(makeDefaultDrafts(dashboard.nodes))
		setNewNodes([])
		setImpact(null)
		setSimulatedChanges(null)
		setSimError(null)
	}, [isOpen, projectId, dashboard.nodes])

	useEffect(() => {
		if (!isOpen) return
		const handleKey = (e: KeyboardEvent) => {
			if (e.key === "Escape" && !isSubmitting && !isSimulating) onClose()
		}
		window.addEventListener("keydown", handleKey)
		return () => window.removeEventListener("keydown", handleKey)
	}, [isOpen, isSubmitting, isSimulating, onClose])

	const hasAndesNodes = useMemo(() => {
		const ids = new Set(editableNodes.map((n) => n.id.toString()))
		return ids.has("1") && ids.has("2") && ids.has("3")
	}, [editableNodes])

	const invalidateSimulation = () => {
		setImpact(null)
		setSimulatedChanges(null)
		setSimError(null)
	}

	const getNodeLabel = (nid: bigint): string => {
		const meta = getNodeMeta(projectId, nid)
		return meta?.title
			? `#${nid.toString()} · ${meta.title}`
			: `Nodo #${nid.toString()}`
	}

	const updateExistingDraft = (
		nidKey: string,
		updater: (prev: ExistingNodeDraft) => ExistingNodeDraft,
	) => {
		invalidateSimulation()
		setExistingDrafts((prev) => {
			const current = prev[nidKey]
			if (!current) return prev
			return { ...prev, [nidKey]: updater(current) }
		})
	}

	const toggleExistingDep = (nidKey: string, depId: bigint) => {
		updateExistingDraft(nidKey, (draft) => {
			const exists = draft.deps.some((d) => d === depId)
			return {
				...draft,
				deps: exists
					? draft.deps.filter((d) => d !== depId)
					: [...draft.deps, depId],
			}
		})
	}

	const handleAddNewNode = () => {
		invalidateSimulation()
		const defaultDate = new Date(Date.now() + 45 * 86_400_000)
			.toISOString()
			.slice(0, 10)
		setNewNodes((prev) => [
			...prev,
			{
				key: `new-${Date.now()}-${prev.length}`,
				payee: "",
				amountStr: "1000",
				deadlineDate: defaultDate,
				deps: [],
			},
		])
	}

	const updateNewNode = (
		key: string,
		updater: (prev: NewNodeDraft) => NewNodeDraft,
	) => {
		invalidateSimulation()
		setNewNodes((prev) => prev.map((n) => (n.key === key ? updater(n) : n)))
	}

	const removeNewNode = (key: string) => {
		invalidateSimulation()
		setNewNodes((prev) => prev.filter((n) => n.key !== key))
	}

	const handleApplyAndesPreset = () => {
		const n1 = editableNodes.find((n) => n.id === 1n)
		const n2 = editableNodes.find((n) => n.id === 2n)
		const n3 = editableNodes.find((n) => n.id === 3n)
		if (!n1 || !n2 || !n3) return

		invalidateSimulation()
		const nextDrafts = makeDefaultDrafts(dashboard.nodes)
		const deltas = [
			{ node: n1, addUsdc: 1000n * USDC_SCALE },
			{ node: n2, addUsdc: 600n * USDC_SCALE },
			{ node: n3, addUsdc: 400n * USDC_SCALE },
		]
		for (const { node, addUsdc } of deltas) {
			nextDrafts[node.id.toString()] = {
				selected: true,
				amountStr: stroopsToInput(node.amount + addUsdc),
				deadlineDate: unixToDateInput(node.deadline + 14n * SECONDS_PER_DAY),
				editDeps: false,
				deps: (node.dependencies ?? []).map((d) => BigInt(d)),
			}
		}
		setExistingDrafts(nextDrafts)
		setNewNodes([])
		setTitle("Adenda v2 AndesTech — Reportes PDF")
		setRationale("Reportes PDF ejecutivos para Portal Minero")
	}

	const buildNodeChanges = (): NodeChange[] => {
		const changes: NodeChange[] = []
		for (const node of editableNodes) {
			const draft = existingDrafts[node.id.toString()]
			if (!draft?.selected) continue
			const newAmount = parseUsdc(draft.amountStr)
			const newDeadline = dateInputToUnix(draft.deadlineDate)
			const currentDeadlineDate = unixToDateInput(node.deadline)
			changes.push({
				target: node.id,
				payee: null,
				amount: newAmount !== node.amount ? newAmount : node.amount,
				deadline:
					draft.deadlineDate !== currentDeadlineDate
						? newDeadline
						: node.deadline,
				dependencies: draft.editDeps ? draft.deps : null,
				meta_hash: null,
			})
		}
		for (const item of newNodes) {
			const payee = item.payee.trim()
			if (!payee) {
				throw new Error(
					"Ingresa una dirección Stellar (G…) para el beneficiario del nuevo nodo.",
				)
			}
			changes.push({
				target: null,
				payee,
				amount: parseUsdc(item.amountStr),
				deadline: dateInputToUnix(item.deadlineDate),
				dependencies: item.deps,
				meta_hash: null,
			})
		}
		if (changes.length === 0) {
			throw new Error(
				"Selecciona al menos un entregable existente o agrega un nuevo nodo.",
			)
		}
		return changes
	}

	const handleSimulate = async () => {
		setSimError(null)
		setImpact(null)
		setSimulatedChanges(null)
		let changes: NodeChange[]
		try {
			changes = buildNodeChanges()
		} catch (err) {
			setSimError({
				code: null,
				message: err instanceof Error ? err.message : String(err),
			})
			return
		}
		setIsSimulating(true)
		try {
			const res = await previewImpact(projectId, changes)
			setImpact(res)
			setSimulatedChanges(changes)
		} catch (err) {
			setSimError(parseAdendaError(err))
		} finally {
			setIsSimulating(false)
		}
	}

	const handleCreate = async () => {
		if (!impact || !simulatedChanges) return
		if (!address) {
			addNotification(
				"Conecta tu wallet de Admin para crear la adenda.",
				"warning",
			)
			return
		}
		setIsSubmitting(true)
		setSimError(null)
		try {
			const nextVersion = project.version + 1n
			const nextAid = Number(project.amendment_count + 1n)
			const amendTitle =
				title.trim() ||
				`Adenda #${nextAid} · v${project.version.toString()}→v${nextVersion.toString()}`
			const amendRationale =
				rationale.trim() ||
				"Modificación de alcance, presupuesto y fechas del proyecto."
			const metaHash = await sha256Hex({
				pid: Number(projectId),
				aid: nextAid,
				title: amendTitle,
				rationale: amendRationale,
			})
			const { amendmentId, txHash } = await createAmendment({
				projectId,
				changes: simulatedChanges,
				metaHash,
				admin: address,
				signTransaction,
			})
			await saveAmendmentMetaApi(Number(projectId), Number(amendmentId), {
				title:
					title.trim() ||
					`Adenda #${amendmentId.toString()} · v${project.version.toString()}→v${nextVersion.toString()}`,
				rationale: amendRationale,
				createdAt: new Date().toISOString(),
			})
			await Promise.all([
				queryClient.invalidateQueries({
					queryKey: dashboardQueryKey(projectId),
				}),
				queryClient.invalidateQueries({
					queryKey: amendmentQueryKey(projectId, amendmentId),
				}),
				queryClient.invalidateQueries({
					queryKey: projectMetaQueryKey(projectId),
				}),
			])
			addNotification(
				`Adenda #${amendmentId.toString()} creada en cadena. Lista para firmas y fondeo CAP-84.`,
				"success",
				{ txHash },
			)
			onCreated(amendmentId)
		} catch (err) {
			const parsed = parseAdendaError(err)
			setSimError(parsed)
			addNotification(parsed.message, "error")
		} finally {
			setIsSubmitting(false)
		}
	}

	return {
		address,
		editableNodes,
		title,
		setTitle,
		rationale,
		setRationale,
		existingDrafts,
		newNodes,
		impact,
		simError,
		isSimulating,
		isSubmitting,
		hasAndesNodes,
		getNodeLabel,
		updateExistingDraft,
		toggleExistingDep,
		handleAddNewNode,
		updateNewNode,
		removeNewNode,
		handleApplyAndesPreset,
		handleSimulate,
		handleCreate,
	}
}
