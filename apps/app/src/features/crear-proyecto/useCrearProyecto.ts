import { useQuery } from "@tanstack/react-query"
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react"
import { useNotification } from "../../hooks/useNotification"
import { contractConfigQueryKey } from "../../hooks/useRole"
import { useWallet } from "../../hooks/useWallet"
import { deriveMuxedContractAddress } from "../../lib/adenda-bell"
import {
	addNode,
	type ContractConfig,
	createProject,
	getAdendaConfig,
	getConfig,
	type PayoutMode,
} from "../../lib/adenda-client"
import { parseAdendaError } from "../../lib/adenda-errors"
import { parseUsdc, shortAddr } from "../../lib/adenda-format"
import { sha256Hex } from "../../lib/adenda-hash"
import { ANDESTECH_PRESET } from "../../lib/adenda-meta"
import { saveRoomNodeMeta, saveRoomProjectMeta } from "../../lib/rooms-client"
import {
	crearBorradoresAndesTech,
	crearBorradorVacio,
	dateIsoToUnixSeconds,
	type NodeDraft,
	type PasoCreacion,
	parseDepsCsv,
	validarBorradoresPendientes,
} from "./modelo"

export function useCrearProyecto() {
	const { address, signTransaction, updateBalances } = useWallet()
	const { addNotification } = useNotification()
	const cfg = getAdendaConfig()
	const env = (import.meta.env ?? {}) as Record<string, string | undefined>

	const { data: contractConfig } = useQuery<ContractConfig>({
		queryKey: contractConfigQueryKey(),
		enabled: Boolean(cfg.adendaContractId),
		staleTime: 5 * 60_000,
		queryFn: () => getConfig(),
	})

	const officialUsdc = contractConfig?.usdc || cfg.usdcContractId || ""

	const [step, setStep] = useState<PasoCreacion>(1)
	const stepHeadingRef = useRef<HTMLHeadingElement | null>(null)
	const primerRenderRef = useRef(true)

	const [projectName, setProjectName] = useState("")
	const [clientName, setClientName] = useState("")
	const [projectDesc, setProjectDesc] = useState("")
	const [funder, setFunder] = useState("")
	const [arbiter, setArbiter] = useState(env.PUBLIC_DEMO_ARBITER || "")
	const [payoutMode, setPayoutMode] = useState<PayoutMode>("ByDeliverable")
	const [createdProjectId, setCreatedProjectId] = useState<bigint | null>(null)
	const [creatingProject, setCreatingProject] = useState(false)

	const [nodeDrafts, setNodeDrafts] = useState<NodeDraft[]>(() => [
		crearBorradorVacio(1),
	])
	const [addingNodes, setAddingNodes] = useState(false)
	const [progressMsg, setProgressMsg] = useState<string | null>(null)
	const [errorMsg, setErrorMsg] = useState<string | null>(null)

	// biome-ignore lint/correctness/useExhaustiveDependencies: `step` is an intentional re-run trigger so focus moves to the new step heading; the effect body only touches refs.
	useEffect(() => {
		if (primerRenderRef.current) {
			primerRenderRef.current = false
			return
		}
		stepHeadingRef.current?.focus()
	}, [step])

	const handleLoadAndesTechPreset = () => {
		setProjectName(ANDESTECH_PRESET.project.name)
		setClientName(ANDESTECH_PRESET.project.client)
		setProjectDesc(ANDESTECH_PRESET.project.description ?? "")
		setFunder(env.PUBLIC_DEMO_CLIENTE || "")
		setArbiter(env.PUBLIC_DEMO_ARBITER || "")
		setNodeDrafts(crearBorradoresAndesTech(env))
		setErrorMsg(null)
		addNotification(
			"Plantilla AndesTech (Portal Minero) cargada con 4 entregables.",
			"success",
		)
	}

	const handleCreateProject = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault()
		setErrorMsg(null)

		if (!address) {
			setErrorMsg(
				"Selecciona un actor Testnet arriba (será el Admin / PM del proyecto).",
			)
			return
		}
		if (!funder.trim()) {
			setErrorMsg("Ingresa la dirección Stellar (G…) del Funder / Cliente.")
			return
		}

		setCreatingProject(true)
		try {
			const trimmedName = projectName.trim()
			const trimmedClient = clientName.trim()
			const trimmedDesc = projectDesc.trim()
			const metaHash =
				trimmedName || trimmedClient || trimmedDesc
					? await sha256Hex({
							name: trimmedName,
							client: trimmedClient || shortAddr(funder.trim()),
							description: trimmedDesc,
						})
					: null
			const { projectId, txHash } = await createProject({
				admin: address,
				funder: funder.trim(),
				arbiter: arbiter.trim() || null,
				payoutMode,
				metaHash,
				signTransaction,
			})
			setCreatedProjectId(projectId)

			await saveRoomProjectMeta(Number(projectId), {
				name: trimmedName || `Proyecto #${projectId.toString()}`,
				client: trimmedClient || shortAddr(funder.trim()),
				description: trimmedDesc || undefined,
				createdAt: new Date().toISOString(),
			})

			addNotification(
				`Proyecto #${projectId.toString()} creado en Stellar.`,
				"success",
				{ txHash },
			)
			void updateBalances()
			setStep(2)
		} catch (err) {
			const parsed = parseAdendaError(err)
			setErrorMsg(parsed.message)
			addNotification(parsed.message, "error")
		} finally {
			setCreatingProject(false)
		}
	}

	const updateDraft = (index: number, patch: Partial<NodeDraft>) => {
		setNodeDrafts((prev) =>
			prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
		)
	}

	const replaceDrafts = (drafts: NodeDraft[]) => {
		setNodeDrafts(drafts)
	}
	const addDraftRow = () => {
		setNodeDrafts((prev) => [
			...prev,
			crearBorradorVacio(
				prev.reduce((max, d) => Math.max(max, d.localId), 0) + 1,
			),
		])
	}

	const removeDraftRow = (index: number) => {
		setNodeDrafts((prev) => prev.filter((_, i) => i !== index))
	}

	const handleAddAllNodes = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault()
		setErrorMsg(null)

		if (createdProjectId == null) {
			setErrorMsg("Primero crea el proyecto en el Paso 1.")
			return
		}

		const pendingDrafts = nodeDrafts.filter((d) => d.createdNodeId == null)
		if (pendingDrafts.length === 0) {
			setStep(3)
			return
		}

		try {
			validarBorradoresPendientes(pendingDrafts)
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : String(err))
			return
		}

		if (!address) {
			setErrorMsg(
				"Selecciona un actor Testnet o conecta tu wallet para continuar.",
			)
			return
		}

		setAddingNodes(true)
		try {
			const total = nodeDrafts.length
			let lastHash: string | undefined

			for (let idx = 0; idx < nodeDrafts.length; idx++) {
				const draft = nodeDrafts[idx]
				if (!draft || draft.createdNodeId != null) continue

				setProgressMsg(
					`Firmando y registrando entregable ${idx + 1} de ${total}: ${draft.title || `Nodo #${idx + 1}`}...`,
				)

				const amount = parseUsdc(draft.amountUsdc)
				const deadline = dateIsoToUnixSeconds(draft.deadlineDate)
				const dependencies = parseDepsCsv(draft.dependenciesCsv)
				const nodeTitle = draft.title.trim() || `Entregable #${idx + 1}`
				const nodeDesc = draft.description.trim()
				const nodeMetaHash = await sha256Hex({
					pid: Number(createdProjectId),
					nid: idx + 1,
					title: nodeTitle,
					description: nodeDesc,
					evidenceURIs: [],
				})

				const { nodeId, txHash } = await addNode({
					projectId: createdProjectId,
					payee: draft.payee.trim(),
					amount,
					deadline,
					dependencies,
					metaHash: nodeMetaHash,
					admin: address,
					signTransaction,
				})
				lastHash = txHash

				await saveRoomNodeMeta(Number(createdProjectId), Number(nodeId), {
					title: draft.title.trim() || `Entregable #${nodeId.toString()}`,
					description: nodeDesc || undefined,
					evidenceURIs: [],
				})

				setNodeDrafts((prev) =>
					prev.map((item, i) =>
						i === idx ? { ...item, createdNodeId: nodeId } : item,
					),
				)
			}

			setProgressMsg(null)
			addNotification(
				`Todos los entregables fueron registrados en el Proyecto #${createdProjectId.toString()}.`,
				"success",
				lastHash ? { txHash: lastHash } : undefined,
			)
			void updateBalances()
			setStep(3)
		} catch (err) {
			const parsed = parseAdendaError(err)
			setErrorMsg(parsed.message)
			setProgressMsg(null)
			addNotification(parsed.message, "error")
		} finally {
			setAddingNodes(false)
		}
	}

	const genesisBellAddress = useMemo(() => {
		if (createdProjectId == null || !cfg.adendaContractId) return null
		try {
			return deriveMuxedContractAddress(
				cfg.adendaContractId,
				createdProjectId,
				0n,
			)
		} catch {
			return null
		}
	}, [cfg.adendaContractId, createdProjectId])

	const handleCopyBell = async () => {
		if (!genesisBellAddress) return
		try {
			await navigator.clipboard.writeText(genesisBellAddress)
			addNotification("Dirección Genesis Bell W… copiada.", "success")
		} catch {
			addNotification("No se pudo copiar la dirección.", "error")
		}
	}

	return {
		address,
		officialUsdc,
		step,
		setStep,
		stepHeadingRef,
		projectName,
		setProjectName,
		clientName,
		setClientName,
		projectDesc,
		setProjectDesc,
		funder,
		setFunder,
		arbiter,
		setArbiter,
		payoutMode,
		setPayoutMode,
		createdProjectId,
		creatingProject,
		nodeDrafts,
		addingNodes,
		progressMsg,
		errorMsg,
		genesisBellAddress,
		handleLoadAndesTechPreset,
		handleCreateProject,
		updateDraft,
		replaceDrafts,
		addDraftRow,
		removeDraftRow,
		handleAddAllNodes,
		handleCopyBell,
	}
}
