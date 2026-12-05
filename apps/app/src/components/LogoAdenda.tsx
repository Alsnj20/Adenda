import logo from "../assets/adenda.svg"

export function LogoAdenda({ className = "h-7" }: { className?: string }) {
	return (
		<img
			src={logo}
			alt=""
			width="46"
			height="38"
			className={`w-auto shrink-0 ${className}`}
		/>
	)
}
