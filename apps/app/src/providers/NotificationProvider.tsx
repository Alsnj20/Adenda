import React, {
	createContext,
	useState,
	type ReactNode,
	useMemo,
	useCallback,
} from "react"
import { txExplorerUrl } from "../lib/testnet-signer"
import "./NotificationProvider.css"

export type NotificationType =
	| "primary"
	| "secondary"
	| "success"
	| "error"
	| "warning"

export interface NotificationOptions {
	txHash?: string
}

interface Notification {
	id: string
	message: string
	type: NotificationType
	txHash?: string
	isVisible: boolean
}

interface NotificationContextType {
	addNotification: (
		message: string,
		type: NotificationType,
		opts?: NotificationOptions,
	) => void
}

const NotificationContext = createContext<NotificationContextType | undefined>(
	undefined,
)

export const NotificationProvider: React.FC<{ children: ReactNode }> = ({
	children,
}) => {
	const [notifications, setNotifications] = useState<Notification[]>([])

	const addNotification = useCallback(
		(
			message: string,
			type: NotificationType,
			opts?: NotificationOptions,
		) => {
			const id = `${type}-${Date.now().toString()}-${Math.random().toString(36).slice(2, 6)}`
			const newNotification: Notification = {
				id,
				message,
				type,
				txHash: opts?.txHash,
				isVisible: true,
			}
			setNotifications((prev) => [...prev, newNotification])

			const visibleMs = opts?.txHash ? 7000 : 3500
			const removeMs = visibleMs + 1500

			setTimeout(() => {
				setNotifications(markRead(id))
			}, visibleMs)

			setTimeout(() => {
				setNotifications(filterOut(id))
			}, removeMs)
		},
		[],
	)

	const contextValue = useMemo(() => ({ addNotification }), [addNotification])

	return (
		<NotificationContext value={contextValue}>
			{children}
			<div className="notification-container">
				{notifications.map((notification) => (
					<div
						key={notification.id}
						className={`notification ${notification.isVisible ? "slide-in" : "slide-out"} notification-${notification.type}`}
					>
						<div>{notification.message}</div>
						{notification.txHash && (
							<div className="notification-tx-link">
								<a
									href={txExplorerUrl(notification.txHash)}
									target="_blank"
									rel="noreferrer"
								>
									Ver tx {notification.txHash.slice(0, 8)}… en stellar.expert ↗
								</a>
							</div>
						)}
					</div>
				))}
			</div>
		</NotificationContext>
	)
}

function markRead(
	id: Notification["id"],
): React.SetStateAction<Notification[]> {
	return (prev) =>
		prev.map((n) => (n.id === id ? { ...n, isVisible: false } : n))
}

function filterOut(
	id: Notification["id"],
): React.SetStateAction<Notification[]> {
	return (prev) => prev.filter((n) => n.id !== id)
}

export { NotificationContext }
export type { NotificationContextType }
