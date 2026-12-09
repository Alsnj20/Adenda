import type { SQL } from "bun"
import type { Context } from "hono"
import { upsertNode } from "../db/repo-nodes"
import { upsertProject } from "../db/repo-projects"
import { type Identity, integerId } from "../http/context"
import { fetchOnChainSnapshot } from "../services/chain"
import {
	audit,
	contractId,
	latestScope,
	membersOf,
	normalizeScope,
	type Room,
} from "./rooms-helpers"

export async function activateRoom(
	sql: SQL,
	c: Context,
	room: Room,
	user: Identity,
	chainProjectId: unknown,
): Promise<Response> {
	const configuredContract = contractId()
	if (!integerId(chainProjectId))
		return c.json({ error: "Invalid Stellar project ID" }, 400)
	if (room.status === "active" && room.chain_project_id === chainProjectId)
		return c.json({ active: true })
	if (!configuredContract)
		return c.json({ error: "Testnet contract is not configured" }, 503)
	const revision = await latestScope(sql, room.project_id)
	if (!revision?.accepted || room.status !== "draft") {
		return c.json({ error: "Accept the latest draft before activation" }, 409)
	}
	const scope = normalizeScope(revision.scope)
	if (!scope)
		return c.json(
			{ error: "Publish a valid scope revision before activation" },
			409,
		)
	const [snapshot, members] = await Promise.all([
		fetchOnChainSnapshot(chainProjectId, configuredContract),
		membersOf(sql, room),
	])
	if (!snapshot?.project || !snapshot.dashboard?.nodes) {
		return c.json({ error: "Stellar setup could not be verified" }, 503)
	}
	const project = snapshot.project
	const client = members.find(
		(member) =>
			member.role === "client" && member.wallets.includes(scope.funder),
	)
	const arbiterId = scope.arbiter
	const arbiter =
		arbiterId == null ||
		members.some(
			(member) =>
				member.role === "arbiter" && member.wallets.includes(arbiterId),
		)
	const assignees = scope.deliverables.map((node) =>
		members.find(
			(member) =>
				(member.role === "business" || member.role === "provider") &&
				member.wallets.includes(node.payee),
		),
	)
	const nodes = snapshot.dashboard.nodes
	const mismatch =
		!client ||
		!arbiter ||
		assignees.some((owner) => !owner) ||
		!user.wallets.includes(scope.admin) ||
		String(project.id) !== chainProjectId ||
		project.meta_hash !== revision.hash ||
		project.cancelled ||
		project.completed ||
		project.admin !== scope.admin ||
		project.funder !== scope.funder ||
		(project.arbiter ?? undefined) !== scope.arbiter ||
		project.payout_mode !== scope.payoutMode ||
		nodes.length !== scope.deliverables.length ||
		scope.deliverables.some((node, i) => {
			const live = nodes.find((entry) => String(entry.id) === String(i + 1))
			return (
				!live ||
				live.payee !== node.payee ||
				String(live.amount) !== node.amount ||
				String(live.deadline) !== node.deadline ||
				JSON.stringify(live.dependencies) !== JSON.stringify(node.dependencies)
			)
		})
	if (mismatch)
		return c.json(
			{
				error:
					"Stellar setup does not match the accepted scope and linked wallets",
			},
			409,
		)

	const active = await sql.begin(async (tx) => {
		await tx`SELECT project_id FROM projects WHERE project_id = ${room.project_id} FOR UPDATE`
		const [updated] = await tx<{ project_id: string }[]>`
			UPDATE projects p SET status = 'active', contract_id = ${configuredContract}, chain_project_id = ${chainProjectId}
			WHERE p.project_id = ${room.project_id} AND p.status = 'draft'
			AND EXISTS (SELECT 1 FROM project_scope_revisions r WHERE r.project_id = p.project_id AND r.accepted_at IS NOT NULL
				AND r.revision = ${revision.revision} AND r.revision = (SELECT MAX(current.revision) FROM project_scope_revisions current WHERE current.project_id = p.project_id))
			AND NOT EXISTS (SELECT 1 FROM projects other WHERE other.contract_id = ${configuredContract} AND other.chain_project_id = ${chainProjectId} AND other.chain_network = 'testnet')
			RETURNING project_id`
		if (!updated) return false
		await upsertProject(tx, {
			pid: Number(room.metadata_pid),
			name: room.name,
			client: client.email,
			description: scope.description,
			metaHash: revision.hash,
		})
		for (const [index, node] of scope.deliverables.entries()) {
			await tx`INSERT INTO project_deliverables (project_id, chain_node_id, provider_user_id, title, description, amount_stroops, deadline_at)
				VALUES (${room.project_id}, ${index + 1}, ${assignees[index]?.userId}, ${node.title}, ${node.description}, ${node.amount}, to_timestamp(${node.deadline}::double precision))`
			await upsertNode(tx, {
				pid: Number(room.metadata_pid),
				nid: index + 1,
				title: node.title,
				description: node.description,
			})
			for (const dependency of node.dependencies) {
				await tx`INSERT INTO deliverable_dependencies (project_id, deliverable_id, dependency_id)
					VALUES (${room.project_id}, ${index + 1}, ${dependency})`
			}
		}
		await audit(tx, room, user, "room_activated")
		return true
	})
	return active
		? c.json({ active })
		: c.json({ error: "Room or scope changed during activation" }, 409)
}
