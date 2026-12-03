import { useState } from "react"
import { paymentAssetSymbol } from "@stellar-scaffold/app-lib"
import { parseUsdc } from "../../lib/adenda-format"
import { type Room, type Scope, roomApi } from "./room-api"
import { buttonClass, cardClass, fieldClass } from "./room-ui"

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
			className={cardClass}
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
			<h2>Proponer alcance</h2>
			<label>
				Descripción
				<textarea
					className={fieldClass}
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
				<label>
					Modo de pago
					<select
						className={fieldClass}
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
					className="grid gap-2 rounded-control border border-borde p-3 md:grid-cols-2"
				>
					<legend>Entregable {index + 1}</legend>
					<label>
						Título
						<input
							className={fieldClass}
							value={row.title}
							onChange={(event) => update(index, "title", event.target.value)}
							required
						/>
					</label>
					<label>
						Descripción
						<input
							className={fieldClass}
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
					<label>
						Monto ({paymentAssetSymbol})
						<input
							className={fieldClass}
							type="number"
							min="0.0000001"
							step="0.0000001"
							value={row.amount}
							onChange={(event) => update(index, "amount", event.target.value)}
							required
						/>
					</label>
					<label>
						Fecha límite
						<input
							className={fieldClass}
							type="datetime-local"
							value={row.deadline}
							onChange={(event) =>
								update(index, "deadline", event.target.value)
							}
							required
						/>
					</label>
					{index > 0 && (
						<label>
							Dependencias (números separados por comas)
							<input
								className={fieldClass}
								value={row.dependencies}
								onChange={(event) =>
									update(index, "dependencies", event.target.value)
								}
							/>
						</label>
					)}
				</fieldset>
			))}
			<div className="flex gap-2">
				<button
					className={buttonClass}
					type="button"
					onClick={() => setRows([...rows, emptyNode()])}
				>
					Añadir entregable
				</button>
				{rows.length > 1 && (
					<button type="button" onClick={() => setRows(rows.slice(0, -1))}>
						Quitar último
					</button>
				)}
				<button className={buttonClass} disabled={busy}>
					Guardar alcance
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
		<label>
			{label}
			<select
				className={fieldClass}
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
