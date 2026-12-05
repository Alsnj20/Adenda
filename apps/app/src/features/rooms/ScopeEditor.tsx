import { paymentAssetSymbol } from "@stellar-scaffold/app-lib"
import { useState } from "react"
import { parseUsdc } from "../../lib/adenda-format"
import { botonPrimario, panel } from "../../styles/controles"
import { ReglasAcuerdoForm } from "./ReglasAcuerdoForm"
import { type Role, type Room, roomApi, type Scope } from "./room-api"
import {
	type DraftNode,
	type OpcionWallet,
	TarjetaEntregableForm,
} from "./TarjetaEntregableForm"

const emptyNode = (): DraftNode => ({
	title: "",
	description: "",
	payee: "",
	amount: "",
	deadline: "",
	dependencies: [],
})

function walletsPorRol(room: Room, rolesPermitidos: Role[]): OpcionWallet[] {
	const mapa = new Map<string, string>()
	for (const member of room.members) {
		if (!rolesPermitidos.includes(member.role)) continue
		for (const address of member.wallets) {
			if (!mapa.has(address)) mapa.set(address, member.email)
		}
	}
	if (rolesPermitidos.includes("business")) {
		for (const address of room.wallets) {
			if (!mapa.has(address)) mapa.set(address, "Tu empresa")
		}
	}
	return [...mapa.entries()].map(([address, etiqueta]) => ({
		address,
		etiqueta,
	}))
}

export function ScopeEditor({
	room,
	path,
	busy,
	run,
}: {
	room: Room
	path: string
	busy: boolean
	run: (work: () => Promise<unknown>, success?: string) => Promise<void>
}) {
	const previous = room.scope?.scope
	const [rows, setRows] = useState<DraftNode[]>(
		() =>
			previous?.deliverables.map((node) => {
				const units = BigInt(node.amount)
				const date = new Date(Number(node.deadline) * 1000)
				return {
					...node,
					amount: `${units / 10_000_000n}.${String(units % 10_000_000n).padStart(7, "0")}`,
					deadline: new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
						.toISOString()
						.slice(0, 16),
					dependencies: [...node.dependencies],
				}
			}) ?? [emptyNode()],
	)
	const [abiertos, setAbiertos] = useState<number[]>(() =>
		rows.map((_, idx) => idx),
	)
	const [payoutMode, setPayoutMode] = useState<Scope["payoutMode"]>(
		previous?.payoutMode ?? "ByDeliverable",
	)
	const [description, setDescription] = useState(previous?.description ?? "")
	const [admin, setAdmin] = useState(
		room.scope?.scope.admin ?? room.wallets[0] ?? "",
	)
	const [funder, setFunder] = useState(room.scope?.scope.funder ?? "")
	const [arbiter, setArbiter] = useState(room.scope?.scope.arbiter ?? "")

	const businessWallets = walletsPorRol(room, ["business"])
	const clientWallets = walletsPorRol(room, ["client"])
	const arbiterWallets = walletsPorRol(room, ["arbiter"])
	const payees = walletsPorRol(room, ["business", "provider"])

	const totalMonto = rows.reduce((sum, row) => {
		const n = Number(row.amount)
		return Number.isFinite(n) && n > 0 ? sum + n : sum
	}, 0)

	const update = (
		index: number,
		field: Exclude<keyof DraftNode, "dependencies">,
		value: string,
	) => {
		setRows((prev) =>
			prev.map((row, pos) => (pos === index ? { ...row, [field]: value } : row)),
		)
	}

	const toggleDep = (index: number, depId: string) => {
		setRows((prev) =>
			prev.map((row, pos) => {
				if (pos !== index) return row
				const existe = row.dependencies.includes(depId)
				const next = existe
					? row.dependencies.filter((id) => id !== depId)
					: [...row.dependencies, depId].sort((a, b) => Number(a) - Number(b))
				return { ...row, dependencies: next }
			}),
		)
	}

	const agregarEntregable = () => {
		const nuevoIdx = rows.length
		setRows((prev) => [...prev, emptyNode()])
		setAbiertos((prev) => [...prev, nuevoIdx])
	}

	const quitarEntregable = (delIdx: number) => {
		const delId = delIdx + 1
		setRows((prev) =>
			prev
				.filter((_, pos) => pos !== delIdx)
				.map((row) => ({
					...row,
					dependencies: row.dependencies
						.map(Number)
						.filter((id) => id !== delId)
						.map((id) => String(id > delId ? id - 1 : id)),
				})),
		)
		setAbiertos((prev) =>
			prev
				.filter((i) => i !== delIdx)
				.map((i) => (i > delIdx ? i - 1 : i)),
		)
	}

	const alternarAbierto = (idx: number) => {
		setAbiertos((prev) =>
			prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
		)
	}

	const asegurarIncompletosAbiertos = () => {
		const faltantes = rows
			.map((row, idx) =>
				!row.title.trim() || !row.payee || !row.amount || !row.deadline
					? idx
					: -1,
			)
			.filter((idx) => idx >= 0)
		if (faltantes.length > 0) {
			setAbiertos((prev) => [...new Set([...prev, ...faltantes])])
		}
	}

	return (
		<form
			className={`${panel} grid min-w-0 gap-6 sm:p-6`}
			onSubmit={(event) => {
				event.preventDefault()
				void run(async () => {
					const scope: Scope = {
						description,
						payoutMode,
						admin,
						funder,
						arbiter,
						deliverables: rows.map((row) => ({
							...row,
							amount: parseUsdc(row.amount).toString(),
							deadline: String(
								Math.floor(new Date(row.deadline).getTime() / 1000),
							),
						})),
					}
					await roomApi(`${path}/scope`, { scope })
				}, "Alcance enviado para aprobación.")
			}}
		>
			<header className="grid gap-1">
				<span className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
					Reglas del acuerdo
				</span>
				<h2 className="m-0 font-marca text-xl font-normal tracking-tight text-texto">
					Propuesta para el cliente
				</h2>
				<p className="m-0 text-sm text-texto-secundario">
					Define el objetivo, el modo de liberación y los entregables que
					revisará el cliente.
				</p>
			</header>

			<ReglasAcuerdoForm
				description={description}
				payoutMode={payoutMode}
				admin={admin}
				funder={funder}
				arbiter={arbiter}
				businessWallets={businessWallets}
				clientWallets={clientWallets}
				arbiterWallets={arbiterWallets}
				onDescriptionChange={setDescription}
				onPayoutModeChange={setPayoutMode}
				onAdminChange={setAdmin}
				onFunderChange={setFunder}
				onArbiterChange={setArbiter}
			/>

			<dl className="m-0 grid grid-cols-1 gap-4 border-0 border-y border-solid border-borde py-4 sm:grid-cols-3">
				<div className="grid gap-1">
					<dt className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
						Entregables
					</dt>
					<dd className="m-0 font-marca text-xl font-normal text-texto">
						{rows.length}
					</dd>
				</div>
				<div className="grid gap-1">
					<dt className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
						Total del acuerdo
					</dt>
					<dd className="m-0 font-marca text-xl font-normal text-texto tabular-nums">
						{totalMonto.toLocaleString("en-US", { maximumFractionDigits: 4 })}{" "}
						<span className="font-etiqueta text-xs text-texto-secundario">
							{paymentAssetSymbol}
						</span>
					</dd>
				</div>
				<div className="grid gap-1">
					<dt className="font-etiqueta text-[10px] tracking-[0.14em] text-texto-secundario uppercase">
						Liberación
					</dt>
					<dd className="m-0 text-sm font-medium text-texto">
						{payoutMode === "AllOrNothing"
							? "Al aprobar el 100%"
							: "Por cada hito aprobado"}
					</dd>
				</div>
			</dl>

			<div className="grid gap-3">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<span className="font-etiqueta text-[11px] tracking-[0.14em] text-texto-secundario uppercase">
						Entregables ({rows.length})
					</span>
					{rows.length > 1 && (
						<button
							type="button"
							onClick={() =>
								setAbiertos(
									abiertos.length === rows.length
										? []
										: rows.map((_, i) => i),
								)
							}
							className="cursor-pointer border-0 bg-transparent p-0 font-etiqueta text-[11px] text-texto-secundario underline underline-offset-4 hover:text-texto"
						>
							{abiertos.length === rows.length
								? "Colapsar todos"
								: "Expandir todos"}
						</button>
					)}
				</div>

				{rows.map((row, index) => (
					<TarjetaEntregableForm
						key={index}
						row={row}
						index={index}
						previos={rows.slice(0, index)}
						payees={payees}
						abierto={abiertos.includes(index)}
						puedeQuitar={rows.length > 1}
						alAlternar={() => alternarAbierto(index)}
						alActualizar={(field, value) => update(index, field, value)}
						alAlternarDep={(depId) => toggleDep(index, depId)}
						alQuitar={() => quitarEntregable(index)}
					/>
				))}

				<button
					type="button"
					onClick={agregarEntregable}
					className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 border border-dashed border-texto-secundario/40 bg-transparent px-4 py-2.5 font-etiqueta text-xs tracking-wider text-texto uppercase transition-colors hover:border-navegacion hover:bg-fondo-niebla"
				>
					+ Añadir entregable
				</button>
			</div>

			<div className="flex flex-wrap items-center justify-end gap-3 border-0 border-t border-solid border-borde pt-4">
				<button
					type="submit"
					onClick={asegurarIncompletosAbiertos}
					className={`${botonPrimario} min-h-11 px-6`}
					disabled={busy}
				>
					Enviar alcance al cliente →
				</button>
			</div>
		</form>
	)
}
