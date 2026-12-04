import { paymentAssetSymbol } from "@stellar-scaffold/app-lib"
import { useState } from "react"
import { parseUsdc } from "../../lib/adenda-format"
import {
	botonPrimario,
	botonSecundario,
	campo,
	panel,
} from "../../styles/controles"
import { type Room, roomApi, type Scope } from "./room-api"

type DraftNode = {
	title: string
	description: string
	payee: string
	amount: string
	deadline: string
	dependencies: string
}
const emptyNode = (): DraftNode => ({
	title: "",
	description: "",
	payee: "",
	amount: "",
	deadline: "",
	dependencies: "",
})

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
	const [rows, setRows] = useState(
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
					dependencies: node.dependencies.join(", "),
				}
			}) ?? [emptyNode()],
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
	const clientWallets = room.members
		.filter((member) => member.role === "client")
		.flatMap((member) => member.wallets)
	const arbiterWallets = room.members
		.filter((member) => member.role === "arbiter")
		.flatMap((member) => member.wallets)
	const payees = [
		...new Set([
			...room.wallets,
			...room.members
				.filter((member) => member.role === "provider")
				.flatMap((member) => member.wallets),
		]),
	]
	const update = (index: number, field: keyof DraftNode, value: string) => {
		setRows((previous) =>
			previous.map((row, position) =>
				position === index ? { ...row, [field]: value } : row,
			),
		)
	}
	return (
		<form
			className={`${panel} grid min-w-0 gap-5 sm:p-6`}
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
							dependencies: row.dependencies
								.split(",")
								.map((x) => x.trim())
								.filter(Boolean),
						})),
					}
					await roomApi(`${path}/scope`, { scope })
				}, "Alcance enviado para aprobación.")
			}}
		>
			<header className="grid gap-1.5">
				<h2 className="m-0 text-xl font-semibold tracking-tight">
					Propuesta para el cliente
				</h2>
				<p className="m-0 text-sm text-texto-secundario">
					El cliente revisará esta versión dentro del proyecto.
				</p>
			</header>
			<label className="grid min-w-0 gap-1.5 text-sm font-medium">
				Descripción
				<textarea
					className={`${campo} w-full`}
					value={description}
					onChange={(event) => setDescription(event.target.value)}
				/>
			</label>
			<div className="grid gap-3 md:grid-cols-2">
				<WalletSelect
					label="Wallet de la empresa"
					wallets={room.wallets}
					value={admin}
					onChange={setAdmin}
				/>
				<WalletSelect
					label="Wallet del cliente"
					wallets={clientWallets}
					value={funder}
					onChange={setFunder}
				/>
				<WalletSelect
					label="Wallet del árbitro"
					wallets={arbiterWallets}
					value={arbiter}
					onChange={setArbiter}
				/>
				<label className="grid min-w-0 gap-1.5 text-sm font-medium">
					Modo de pago
					<select
						className={`${campo} w-full`}
						value={payoutMode}
						onChange={(event) =>
							setPayoutMode(event.target.value as Scope["payoutMode"])
						}
					>
						<option value="ByDeliverable">Por entregable</option>
						<option value="AllOrNothing">Al final</option>
					</select>
				</label>
			</div>
			{rows.map((row, index) => (
				<fieldset
					key={index}
					className="grid min-w-0 gap-3 rounded-control border border-borde bg-fondo p-3 sm:grid-cols-2 sm:p-4"
				>
					<legend className="px-1 text-sm font-semibold">
						Entregable {index + 1}
					</legend>
					<label className="grid min-w-0 gap-1.5 text-sm font-medium">
						Título
						<input
							className={`${campo} w-full`}
							value={row.title}
							onChange={(event) => update(index, "title", event.target.value)}
							required
						/>
					</label>
					<label className="grid min-w-0 gap-1.5 text-sm font-medium">
						Descripción
						<input
							className={`${campo} w-full`}
							value={row.description}
							onChange={(event) =>
								update(index, "description", event.target.value)
							}
						/>
					</label>
					<WalletSelect
						label="Responsable"
						wallets={payees}
						value={row.payee}
						onChange={(value) => update(index, "payee", value)}
					/>
					<label className="grid min-w-0 gap-1.5 text-sm font-medium">
						Monto ({paymentAssetSymbol})
						<input
							className={`${campo} w-full`}
							type="number"
							min="0.0000001"
							step="0.0000001"
							value={row.amount}
							onChange={(event) => update(index, "amount", event.target.value)}
							required
						/>
					</label>
					<label className="grid min-w-0 gap-1.5 text-sm font-medium">
						Fecha límite
						<input
							className={`${campo} w-full`}
							type="datetime-local"
							value={row.deadline}
							onChange={(event) =>
								update(index, "deadline", event.target.value)
							}
							required
						/>
					</label>
					{index > 0 && (
						<label className="grid min-w-0 gap-1.5 text-sm font-medium">
							Dependencias (números separados por comas)
							<input
								className={`${campo} w-full`}
								value={row.dependencies}
								onChange={(event) =>
									update(index, "dependencies", event.target.value)
								}
							/>
						</label>
					)}
				</fieldset>
			))}
			<div className="flex flex-wrap gap-2 border-t border-borde pt-4">
				<button
					className={botonSecundario}
					type="button"
					onClick={() => setRows([...rows, emptyNode()])}
				>
					Añadir entregable
				</button>
				{rows.length > 1 && (
					<button
						className={botonSecundario}
						type="button"
						onClick={() => setRows(rows.slice(0, -1))}
					>
						Quitar último
					</button>
				)}
				<button type="submit" className={botonPrimario} disabled={busy}>
					Enviar alcance al cliente
				</button>
			</div>
		</form>
	)
}

function WalletSelect({
	label,
	wallets,
	value,
	onChange,
}: {
	label: string
	wallets: string[]
	value: string
	onChange: (value: string) => void
}) {
	return (
		<label className="grid min-w-0 gap-1.5 text-sm font-medium">
			{label}
			<select
				className={`${campo} w-full`}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				required
			>
				<option value="">
					{wallets.length ? "Selecciona una wallet" : "Sin wallets vinculadas"}
				</option>
				{wallets.map((wallet) => (
					<option key={wallet} value={wallet}>
						{wallet}
					</option>
				))}
			</select>
		</label>
	)
}
