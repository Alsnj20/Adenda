import type { SQL } from "bun"
import { getBundle } from "../db/repo-projects"
import type { Identity } from "../http/context"
import { fetchAmendment, fetchOnChainSnapshot } from "../services/chain"
import { latestScope, membersOf, type Room } from "./rooms-helpers"

export async function buildRoomView(sql: SQL, room: Room, user: Identity) {
	const full = room.role === "business" || room.role === "client"
	const active = Boolean(room.chain_project_id && room.contract_id)
	const [scope, members, pendingInvitations, snapshot, assignments, metadata] =
		await Promise.all([
			full ? latestScope(sql, room.project_id) : null,
			full ? membersOf(sql, room) : [],
			full
				? sql<{ email: string; role: string; wallet: string | null }[]>`
					SELECT email, role, wallet FROM project_invitations
					WHERE project_id = ${room.project_id} AND accepted_at IS NULL
						AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at`
				: [],
			room.chain_project_id && room.contract_id
				? fetchOnChainSnapshot(room.chain_project_id, room.contract_id)
				: null,
			sql<
				{
					id: string
					provider_user_id: string
					title: string
					description: string
					status: string
					amount: string
					deadline: string
				}[]
			>`
				SELECT chain_node_id::text AS id, provider_user_id, title, description, status, amount_stroops::text AS amount,
					extract(epoch from deadline_at)::bigint::text AS deadline
				FROM project_deliverables WHERE project_id = ${room.project_id} ORDER BY chain_node_id`,
			active
				? getBundle(
						sql,
						Number(room.metadata_pid),
						Number(room.chain_project_id),
					)
				: null,
		])
	const byId = new Map(assignments.map((node) => [node.id, node]))
	const dashboard = snapshot?.dashboard
	const chainNodes = new Map(
		dashboard?.nodes?.map((node) => [String(node.id), node]),
	)
	const ids = chainNodes.size ? [...chainNodes.keys()] : [...byId.keys()]
	const deliverables = ids.map((id) => {
		const live = chainNodes.get(id)
		const node = byId.get(id)
		const chainMeta = metadata?.nodes.find((entry) => String(entry.nid) === id)
		const own =
			node?.provider_user_id === user.userId ||
			(room.role === "provider" &&
				live?.payee &&
				user.wallets.includes(live.payee))
		const common = {
			id,
			title: node?.title ?? chainMeta?.title ?? `Entregable #${id}`,
			status: live?.status ?? node?.status,
		}
		if (
			!full &&
			!own &&
			!(room.role === "arbiter" && common.status === "Disputed")
		)
			return common
		return {
			...common,
			description: node?.description ?? chainMeta?.description,
			amount: live?.amount ?? node?.amount,
			deadline: live?.deadline ?? node?.deadline,
			payee: live?.payee,
			fundedAmount: live?.funded_amount,
			dependencies: live?.dependencies,
			blocked: live?.blocked,
			deliveredAt: live?.delivered_at,
			reviewDeadline: live?.review_deadline,
			disputes:
				metadata?.disputes.filter((entry) => String(entry.nid) === id) ?? [],
		}
	})
	const pendingId = snapshot?.project?.pending_amendment_id
	const amendment =
		pendingId && room.chain_project_id && room.contract_id
			? await fetchAmendment(room.chain_project_id, pendingId, room.contract_id)
			: null
	const pendingAmendment = amendment && {
		id: amendment.id,
		requiredSigners: full
			? amendment.required_signers
			: amendment.required_signers?.filter((address) =>
					user.wallets.includes(address),
				),
		signatures: full
			? amendment.signatures
			: amendment.signatures?.filter((address) =>
					user.wallets.includes(address),
				),
		...(full
			? {
					requiredFunding: amendment.required_funding,
					fundedAmount: amendment.funded_so_far,
				}
			: {}),
	}
	return {
		projectId: room.project_id,
		name: room.name,
		status: room.status,
		role: room.role,
		...(room.role === "business" ? { joinCode: room.join_code } : {}),
		chainProjectId: room.chain_project_id,
		contractId: room.contract_id,
		wallets: user.wallets,
		members,
		pendingInvitations,
		scope,
		deliverables,
		pendingAmendment,
		...(full ? { dashboard, project: snapshot?.project } : {}),
	}
}
