import type { NodeView } from "../lib/adenda-client"
import { getNodeSemaphore, type SemaphoreColor } from "../lib/adenda-graph"

const PALETA_ESTADO: Record<
	SemaphoreColor,
	{ acento: string; pillBg: string; pillText: string }
> = {
	green: { acento: "#0e9f6e", pillBg: "#dcfce7", pillText: "#15803d" },
	yellow: { acento: "#d97706", pillBg: "#fef3c7", pillText: "#92400e" },
	red: { acento: "#e02424", pillBg: "#fee2e2", pillText: "#b91c1c" },
	gray: { acento: "#6b7280", pillBg: "#f3f4f6", pillText: "#4b5563" },
}

const STATUS_ES: Record<string, string> = {
	Draft: "Borrador",
	Funded: "Fondeado",
	Delivered: "Entregado (7d)",
	Disputed: "En disputa",
	Approved: "Aprobado",
	Released: "Pagado",
	Cancelled: "Cancelado",
}

function truncate(text: string, maxLen: number): string {
	return text.length <= maxLen ? text : `${text.slice(0, maxLen - 1)}…`
}

function ratioFondeo(node: NodeView): number {
	if (node.status === "Approved" || node.status === "Released") return 1
	if (node.amount <= 0n) return 0
	const pct = Number((node.funded_amount * 100n) / node.amount) / 100
	return Math.min(1, Math.max(0, pct))
}

export function NodoDagSvg({
	id,
	x,
	y,
	width,
	height,
	node,
	title,
	amountLabel,
	shadowId,
	isSelected,
	isFocus,
	dimmed,
	tieneEntrada,
	tieneSalida,
	onHover,
	onSelect,
}: {
	id: number
	x: number
	y: number
	width: number
	height: number
	node: NodeView
	title: string
	amountLabel: string
	shadowId: string
	isSelected: boolean
	isFocus: boolean
	dimmed: boolean
	tieneEntrada: boolean
	tieneSalida: boolean
	onHover: (id: number | null) => void
	onSelect: (nodeId: bigint) => void
}) {
	const sem = getNodeSemaphore(node)
	const palette = PALETA_ESTADO[sem]
	const statusLabel = STATUS_ES[node.status] ?? node.status
	const pillW = Math.max(66, statusLabel.length * 6.5 + 16)
	const pct = ratioFondeo(node)

	return (
		/* biome-ignore lint/a11y/useSemanticElements: SVG no admite botones HTML nativos. */
		<g
			transform={`translate(${x}, ${y})`}
			opacity={dimmed ? 0.45 : 1}
			className="cursor-pointer"
			onMouseEnter={() => onHover(id)}
			onMouseLeave={() => onHover(null)}
			onClick={() => onSelect(node.id)}
			role="button"
			tabIndex={0}
			aria-label={`Nodo ${id}: ${title}, ${amountLabel}, ${statusLabel}`}
			onKeyDown={(e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault()
					onSelect(node.id)
				}
			}}
		>
			<rect
				width={width}
				height={height}
				fill="#ffffff"
				stroke={isSelected || isFocus ? "#0b0d0b" : "#dfe3dc"}
				strokeWidth={isSelected || isFocus ? 1.75 : 1}
				filter={`url(#${shadowId})`}
			/>

			<circle cx={18} cy={22} r={3.5} fill={palette.acento} />
			<text
				x={28}
				y={26}
				fontSize="11"
				fontWeight="500"
				fill="#6b7280"
				fontFamily="Azeret Mono, ui-monospace, monospace"
			>
				#{String(id).padStart(2, "0")}
			</text>

			<rect
				x={width - pillW - 12}
				y={14}
				width={pillW}
				height={19}
				fill={palette.pillBg}
			/>
			<text
				x={width - pillW / 2 - 12}
				y={27}
				fontSize="10"
				fontWeight="500"
				fill={palette.pillText}
				textAnchor="middle"
				fontFamily="Azeret Mono, ui-monospace, monospace"
			>
				{statusLabel}
			</text>

			<text
				x={14}
				y={56}
				fontSize="14"
				fontWeight="600"
				fill="#0b0d0b"
				fontFamily="Plus Jakarta Sans, Inter, sans-serif"
			>
				{truncate(title, 23)}
			</text>

			<text
				x={14}
				y={82}
				fontSize="13"
				fontWeight="500"
				fill="#0b0d0b"
				fontFamily="Azeret Mono, ui-monospace, monospace"
			>
				{amountLabel}
			</text>
			<text
				x={width - 14}
				y={82}
				fontSize="10"
				fill={node.blocked ? "#92400e" : "#6b7280"}
				textAnchor="end"
				fontFamily="Azeret Mono, ui-monospace, monospace"
			>
				{node.blocked
					? "Bloqueado"
					: node.status === "Released"
						? "Liberado"
						: pct > 0
							? `${Math.round(pct * 100)}%`
							: ""}
			</text>

			<rect x={0} y={height - 3} width={width} height={3} fill="#edf0ea" />
			{pct > 0 && (
				<rect
					x={0}
					y={height - 3}
					width={Math.round(width * pct)}
					height={3}
					fill={palette.acento}
				/>
			)}

			{tieneEntrada && (
				<circle
					cx={0}
					cy={height / 2}
					r={4}
					fill="#ffffff"
					stroke={isFocus ? "#0b0d0b" : "#8b9487"}
					strokeWidth={1.5}
				/>
			)}
			{tieneSalida && (
				<circle
					cx={width}
					cy={height / 2}
					r={4}
					fill="#ffffff"
					stroke={isFocus ? "#0b0d0b" : "#8b9487"}
					strokeWidth={1.5}
				/>
			)}
		</g>
	)
}
