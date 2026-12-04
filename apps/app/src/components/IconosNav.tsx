const baseProps = {
	width: 17,
	height: 17,
	viewBox: "0 0 20 20",
	fill: "none",
	stroke: "currentColor",
	strokeWidth: 1.6,
	strokeLinecap: "square" as const,
	strokeLinejoin: "miter" as const,
	"aria-hidden": true,
	className: "shrink-0",
}

export function IconoOverview() {
	return (
		<svg {...baseProps}>
			<title>Resumen</title>
			<rect x="3" y="3" width="5.5" height="5.5" />
			<rect x="11.5" y="3" width="5.5" height="5.5" />
			<rect x="3" y="11.5" width="5.5" height="5.5" />
			<rect x="11.5" y="11.5" width="5.5" height="5.5" />
		</svg>
	)
}

export function IconoProyectos() {
	return (
		<svg {...baseProps}>
			<title>Proyectos</title>
			<path d="M2.5 5.5H8L9.5 7.5H17.5V16H2.5V5.5Z" />
		</svg>
	)
}

export function IconoTesoreria() {
	return (
		<svg {...baseProps}>
			<title>Tesorería</title>
			<rect x="2.5" y="4.5" width="15" height="11" />
			<path d="M13 10H17.5" />
			<circle cx="13" cy="10" r="1" fill="currentColor" stroke="none" />
		</svg>
	)
}

export function IconoSquads() {
	return (
		<svg {...baseProps}>
			<title>Squads</title>
			<circle cx="7.5" cy="7" r="2.5" />
			<path d="M3 16C3 13.5 5 12 7.5 12C10 12 12 13.5 12 16" />
			<circle cx="14" cy="7.5" r="2" />
			<path d="M13.5 12.2C15.5 12.4 17 13.8 17 16" />
		</svg>
	)
}

export function IconoConfiguracion() {
	return (
		<svg {...baseProps}>
			<title>Configuración</title>
			<path d="M3 6H17" />
			<path d="M3 14H17" />
			<rect x="6" y="4" width="3" height="4" fill="#0B0D0B" />
			<rect x="11" y="12" width="3" height="4" fill="#0B0D0B" />
		</svg>
	)
}

export function IconoSalir() {
	return (
		<svg {...baseProps} width={15} height={15}>
			<title>Salir</title>
			<path d="M11 3.5H4V16.5H11" />
			<path d="M8.5 10H16.5" />
			<path d="M13.5 7L16.5 10L13.5 13" />
		</svg>
	)
}

export function IconoBuscar() {
	return (
		<svg {...baseProps} width={15} height={15}>
			<title>Buscar</title>
			<circle cx="9" cy="9" r="5" />
			<path d="M13 13L17 17" />
		</svg>
	)
}
