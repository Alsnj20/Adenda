import { StrKey } from "@stellar/stellar-sdk"
import type { SQL } from "bun"
import { type Identity, integerId, str } from "../http/context"

export type Role = "business" | "client" | "provider" | "arbiter" | "operator"

export interface Room {
	project_id: string
	metadata_pid: string
	name: string
	status: string
	chain_project_id: string | null
	chain_network: string
	contract_id: string | null
	join_code: string | null
	role: Role | null
}

export interface Deliverable {
	title: string
	description: string
	payee: string
	amount: string
	deadline: string
	dependencies: string[]
}

export interface Scope {
	description: string
	admin: string
	funder: string
	arbiter?: string
	payoutMode: "ByDeliverable" | "AllOrNothing"
	deliverables: Deliverable[]
}

export const contractId = () => process.env.PUBLIC_ADENDA_CONTRACT_ID || ""

const validWallet = (value: unknown): value is string =>
	typeof value === "string" && StrKey.isValidEd25519PublicKey(value)

export function normalizeScope(raw: unknown): Scope | null {
	if (!raw || typeof raw !== "object") return null
	const { admin, funder, arbiter, payoutMode, deliverables, description } =
		raw as Partial<Scope>
	if (
		!validWallet(admin) ||
		!validWallet(funder) ||
		admin === funder ||
		(arbiter && !validWallet(arbiter))
	)
		return null
	if (arbiter === admin || arbiter === funder) return null
	if (payoutMode !== "ByDeliverable" && payoutMode !== "AllOrNothing")
		return null
	if (
		!Array.isArray(deliverables) ||
		deliverables.length === 0 ||
		deliverables.length > 50
	)
		return null
	const nodes: Deliverable[] = []
	for (const [index, node] of deliverables.entries()) {
		if (
			!node ||
			!str(node.title) ||
			!validWallet(node.payee) ||
			typeof node.amount !== "string" ||
			!/^[1-9]\d{0,38}$/.test(node.amount) ||
			BigInt(node.amount) >= 2n ** 127n ||
			!integerId(node.deadline) ||
			Number(node.deadline) > 253402300799 ||
			!Array.isArray(node.dependencies) ||
			!node.dependencies.every((id) => integerId(id) && Number(id) <= index) ||
			new Set(node.dependencies).size !== node.dependencies.length
		)
			return null
		nodes.push({
			title: str(node.title),
			description: str(node.description),
			payee: node.payee,
			amount: node.amount,
			deadline: node.deadline,
			dependencies: node.dependencies,
		})
	}
	return {
		description: str(description),
		admin,
		funder,
		...(arbiter ? { arbiter } : {}),
		payoutMode,
		deliverables: nodes,
	}
}

export async function getRoom(
	sql: SQL,
	user: Identity,
	id: string,
	byChainId = false,
): Promise<Room | undefined> {
	const [room] = byChainId
		? await sql<Room[]>`
			SELECT p.project_id, p.metadata_pid::text, p.name, p.status, p.chain_project_id::text, p.chain_network, p.contract_id, p.join_code, m.role
			FROM projects p LEFT JOIN project_memberships m ON m.project_id = p.project_id
				AND m.user_id = ${user.userId} AND m.status = 'active'
			WHERE p.chain_project_id = ${id} AND p.contract_id = ${contractId()} AND p.chain_network = 'testnet'`
		: await sql<Room[]>`
			SELECT p.project_id, p.metadata_pid::text, p.name, p.status, p.chain_project_id::text, p.chain_network, p.contract_id, p.join_code, m.role
			FROM projects p LEFT JOIN project_memberships m ON m.project_id = p.project_id
				AND m.user_id = ${user.userId} AND m.status = 'active'
			WHERE p.project_id = ${id}`
	return room
}

export async function membersOf(sql: SQL, room: Room) {
	return sql<
		{
			userId: string
			email: string
			role: Role
			wallets: string[]
			invitedWallet: string | null
		}[]
	>`
		SELECT m.user_id AS "userId", u.email, m.role,
			COALESCE(array_agg(w.public_key ORDER BY w.public_key) FILTER (WHERE w.public_key IS NOT NULL), ARRAY[]::text[]) AS wallets,
			MAX(i.wallet) AS "invitedWallet"
		FROM project_memberships m JOIN app_users u USING (user_id)
		LEFT JOIN wallet_links w ON w.user_id = m.user_id AND w.network = 'testnet'
		LEFT JOIN project_invitations i ON i.project_id = m.project_id AND lower(i.email) = lower(u.email)
		WHERE m.project_id = ${room.project_id} AND m.status = 'active'
		GROUP BY m.user_id, u.email, m.role ORDER BY m.role, u.email`
}

export async function latestScope(sql: SQL, id: string) {
	const [revision] = await sql<
		{ revision: number; hash: string; accepted: boolean; scope: Scope }[]
	>`
		SELECT revision, scope_hash AS hash, accepted_at IS NOT NULL AS accepted, scope
		FROM project_scope_revisions WHERE project_id = ${id} ORDER BY revision DESC LIMIT 1`
	return revision ?? null
}

export async function audit(
	sql: SQL,
	room: Room,
	user: Identity,
	action: string,
	details = {},
) {
	await sql`INSERT INTO project_audit_events (project_id, actor_user_id, event_type, details)
		VALUES (${room.project_id}, ${user.userId}, ${action}, ${JSON.stringify(details)}::text::jsonb)`
}
