import type { SQL } from "bun"
import { randomBytes } from "node:crypto"
import { StrKey } from "@stellar/stellar-sdk"
import { appOrigin, sendMail } from "./auth"
import { sha256Hex } from "./lib/hash"
import { jsonResponse } from "./legacy-http"
import { getBundle, upsertProject } from "./db/repo-projects"
import { upsertNode } from "./db/repo-nodes"
import { fetchAmendment, fetchOnChainSnapshot } from "./services/chain"
import type { Identity } from "./wallet-routes"
import { isUuid } from "./wallet-routes"

export type Role = "business" | "client" | "provider" | "arbiter" | "operator"
export type Room = {
	project_id: string
	metadata_pid: string
	name: string
	status: string
	chain_project_id: string | null
	chain_network: string
	contract_id: string | null
	role: Role | null
}
type Deliverable = {
	title: string; description: string; payee: string; amount: string; deadline: string; dependencies: string[]
}
type Scope = {
	description: string
	admin: string
	funder: string
	arbiter?: string
	payoutMode: "ByDeliverable" | "AllOrNothing"
	deliverables: Deliverable[]
}
export const contractId = () => process.env.PUBLIC_ADENDA_CONTRACT_ID || ""
const text = (value: unknown) => typeof value === "string" ? value.trim() : ""
export const integerId = (value: unknown) =>
	typeof value === "string" && /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(Number(value))
const validWallet = (value: unknown): value is string =>
	typeof value === "string" && StrKey.isValidEd25519PublicKey(value)

function normalizeScope(raw: unknown): Scope | null {
	if (!raw || typeof raw !== "object") return null
	const { admin, funder, arbiter, payoutMode, deliverables, description } = raw as Partial<Scope>
	if (!validWallet(admin) || !validWallet(funder) || admin === funder || (arbiter && !validWallet(arbiter))) return null
	if (arbiter === admin || arbiter === funder) return null
	if (payoutMode !== "ByDeliverable" && payoutMode !== "AllOrNothing") return null
	if (!Array.isArray(deliverables) || deliverables.length === 0 || deliverables.length > 50) return null
	const nodes: Deliverable[] = []
	for (const [index, node] of deliverables.entries()) {
		if (!node || !text(node.title) || !validWallet(node.payee) ||
			typeof node.amount !== "string" || !/^[1-9]\d{0,38}$/.test(node.amount) ||
			BigInt(node.amount) >= 2n ** 127n ||
			!integerId(node.deadline) || Number(node.deadline) > 253402300799 ||
			!Array.isArray(node.dependencies) || !node.dependencies.every((id) => integerId(id) && Number(id) <= index) ||
			new Set(node.dependencies).size !== node.dependencies.length) return null
		nodes.push({ title: text(node.title), description: text(node.description), payee: node.payee,
			amount: node.amount, deadline: node.deadline, dependencies: node.dependencies })
	}
	return { description: text(description), admin, funder, ...(arbiter ? { arbiter } : {}), payoutMode, deliverables: nodes }
}

export async function getRoom(sql: SQL, user: Identity, id: string, byChainId = false): Promise<Room | undefined> {
	const [room] = await sql<Room[]>`
		SELECT p.project_id, p.metadata_pid::text, p.name, p.status, p.chain_project_id::text, p.chain_network, p.contract_id, m.role
		FROM projects p LEFT JOIN project_memberships m ON m.project_id = p.project_id
			AND m.user_id = ${user.userId} AND m.status = 'active'
		WHERE ${byChainId
			? sql`p.chain_project_id = ${id} AND p.contract_id = ${contractId()} AND p.chain_network = 'testnet'`
			: sql`p.project_id = ${id}`}`
	return room
}

async function membersOf(sql: SQL, room: Room) {
	return sql<{ userId: string; email: string; role: Role; wallets: string[] }[]>`
		SELECT m.user_id AS "userId", u.email, m.role,
			COALESCE(array_agg(w.public_key ORDER BY w.public_key) FILTER (WHERE w.public_key IS NOT NULL), ARRAY[]::text[]) AS wallets
		FROM project_memberships m JOIN app_users u USING (user_id)
		LEFT JOIN wallet_links w ON w.user_id = m.user_id AND w.network = 'testnet'
		WHERE m.project_id = ${room.project_id} AND m.status = 'active'
		GROUP BY m.user_id, u.email, m.role ORDER BY m.role, u.email`
}

async function latestScope(sql: SQL, id: string) {
	const [revision] = await sql<{ revision: number; hash: string; accepted: boolean; scope: Scope }[]>`
		SELECT revision, scope_hash AS hash, accepted_at IS NOT NULL AS accepted, scope
		FROM project_scope_revisions WHERE project_id = ${id} ORDER BY revision DESC LIMIT 1`
	return revision ?? null
}

async function viewRoom(sql: SQL, req: Request, room: Room, user: Identity) {
	const full = room.role === "business" || room.role === "client"
	const active = Boolean(room.chain_project_id && room.contract_id)
	const [scope, members, snapshot, assignments, metadata] = await Promise.all([
		full ? latestScope(sql, room.project_id) : null,
		full ? membersOf(sql, room) : [],
		room.chain_project_id && room.contract_id ? fetchOnChainSnapshot(room.chain_project_id, room.contract_id) : null,
		sql`SELECT chain_node_id::text AS id, provider_user_id, title, description, status, amount_stroops::text AS amount,
			extract(epoch from deadline_at)::bigint::text AS deadline
			FROM project_deliverables WHERE project_id = ${room.project_id} ORDER BY chain_node_id`,
		active ? getBundle(sql, Number(room.metadata_pid), Number(room.chain_project_id)) : null,
	])
	const byId = new Map(assignments.map((node) => [node.id, node]))
	const dashboard = snapshot?.dashboard
	const chainNodes = new Map(dashboard?.nodes?.map((node) => [String(node.id), node]))
	const ids = chainNodes.size ? [...chainNodes.keys()] : [...byId.keys()]
	const deliverables = ids.map((id) => {
		const live = chainNodes.get(id)
		const node = byId.get(id)
		const chainMeta = metadata?.nodes.find((entry) => String(entry.nid) === id)
		const own = node?.provider_user_id === user.userId ||
			(room.role === "provider" && live?.payee && user.wallets.includes(live.payee))
		const common = { id, title: node?.title ?? chainMeta?.title ?? `Entregable #${id}`, status: live?.status ?? node?.status }
		if (!full && !own && !(room.role === "arbiter" && common.status === "Disputed")) return common
		return { ...common, description: node?.description ?? chainMeta?.description, amount: live?.amount ?? node?.amount,
			deadline: live?.deadline ?? node?.deadline, payee: live?.payee, fundedAmount: live?.funded_amount,
			dependencies: live?.dependencies, blocked: live?.blocked, deliveredAt: live?.delivered_at, reviewDeadline: live?.review_deadline,
			disputes: metadata?.disputes.filter((entry) => String(entry.nid) === id) ?? [] }
	})
	const pendingId = snapshot?.project?.pending_amendment_id
	const amendment = pendingId && room.chain_project_id && room.contract_id
		? await fetchAmendment(room.chain_project_id, pendingId, room.contract_id)
		: null
	const pendingAmendment = amendment && {
		id: amendment.id,
		requiredSigners: full ? amendment.required_signers : amendment.required_signers?.filter((address) => user.wallets.includes(address)),
		signatures: full ? amendment.signatures : amendment.signatures?.filter((address) => user.wallets.includes(address)),
		...(full ? { requiredFunding: amendment.required_funding, fundedAmount: amendment.funded_so_far } : {}),
	}
	return jsonResponse(req, {
		projectId: room.project_id, name: room.name, status: room.status, role: room.role,
		chainProjectId: room.chain_project_id, contractId: room.contract_id, wallets: user.wallets,
		members, scope, deliverables, pendingAmendment, ...(full ? { dashboard, project: snapshot?.project } : {}),
	})
}

async function activateRoom(sql: SQL, req: Request, room: Room, user: Identity, chainProjectId: unknown) {
	const configuredContract = contractId()
	if (!integerId(chainProjectId)) return jsonResponse(req, { error: "Invalid Stellar project ID" }, 400)
	if (room.status === "active" && room.chain_project_id === chainProjectId) return jsonResponse(req, { active: true })
	if (!configuredContract) return jsonResponse(req, { error: "Testnet contract is not configured" }, 503)
	const revision = await latestScope(sql, room.project_id)
	if (!revision?.accepted || room.status !== "draft") return jsonResponse(req, { error: "Accept the latest draft before activation" }, 409)
	const scope = normalizeScope(revision.scope)
	if (!scope) return jsonResponse(req, { error: "Publish a valid scope revision before activation" }, 409)
	const [snapshot, members] = await Promise.all([fetchOnChainSnapshot(chainProjectId, configuredContract), membersOf(sql, room)])
	if (!snapshot?.project || !snapshot.dashboard?.nodes) return jsonResponse(req, { error: "Stellar setup could not be verified" }, 503)
	const project = snapshot.project
	const client = members.find((member) => member.role === "client" && member.wallets.includes(scope.funder))
	const arbiter = !scope.arbiter || members.some((member) => member.role === "arbiter" && member.wallets.includes(scope.arbiter!))
	const assignees = scope.deliverables.map((node) =>
		members.find((member) => (member.role === "business" || member.role === "provider") && member.wallets.includes(node.payee)))
	const nodes = snapshot.dashboard.nodes
	if (!client || !arbiter || assignees.some((owner) => !owner) || !user.wallets.includes(scope.admin) ||
		String(project.id) !== chainProjectId || project.meta_hash !== revision.hash || project.cancelled || project.completed ||
		project.admin !== scope.admin || project.funder !== scope.funder || (project.arbiter ?? undefined) !== scope.arbiter ||
		project.payout_mode !== scope.payoutMode || nodes.length !== scope.deliverables.length ||
		scope.deliverables.some((node, i) => {
			const live = nodes.find((entry) => String(entry.id) === String(i + 1))
			return !live || live.payee !== node.payee || String(live.amount) !== node.amount ||
				String(live.deadline) !== node.deadline || JSON.stringify(live.dependencies) !== JSON.stringify(node.dependencies)
		})) return jsonResponse(req, { error: "Stellar setup does not match the accepted scope and linked wallets" }, 409)

	const active = await sql.begin(async (tx) => {
		await tx`SELECT project_id FROM projects WHERE project_id = ${room.project_id} FOR UPDATE`
		const [updated] = await tx`
			UPDATE projects p SET status = 'active', contract_id = ${configuredContract}, chain_project_id = ${chainProjectId}
			WHERE p.project_id = ${room.project_id} AND p.status = 'draft'
			AND EXISTS (SELECT 1 FROM project_scope_revisions r WHERE r.project_id = p.project_id AND r.accepted_at IS NOT NULL
				AND r.revision = ${revision.revision} AND r.revision = (SELECT MAX(current.revision) FROM project_scope_revisions current WHERE current.project_id = p.project_id))
			AND NOT EXISTS (SELECT 1 FROM projects other WHERE other.contract_id = ${configuredContract} AND other.chain_project_id = ${chainProjectId} AND other.chain_network = 'testnet')
			RETURNING project_id`
		if (!updated) return false
		await upsertProject(tx, { pid: Number(room.metadata_pid), name: room.name, client: client.email, description: scope.description, metaHash: revision.hash })
		for (const [index, node] of scope.deliverables.entries()) {
			await tx`INSERT INTO project_deliverables (project_id, chain_node_id, provider_user_id, title, description, amount_stroops, deadline_at)
				VALUES (${room.project_id}, ${index + 1}, ${assignees[index]!.userId}, ${node.title}, ${node.description}, ${node.amount}, to_timestamp(${node.deadline}::double precision))`
			await upsertNode(tx, { pid: Number(room.metadata_pid), nid: index + 1, title: node.title, description: node.description })
			for (const dependency of node.dependencies) {
				await tx`INSERT INTO deliverable_dependencies (project_id, deliverable_id, dependency_id)
					VALUES (${room.project_id}, ${index + 1}, ${dependency})`
			}
		}
		await audit(tx, room, user, "room_activated")
		return true
	})
	return active ? jsonResponse(req, { active }) : jsonResponse(req, { error: "Room or scope changed during activation" }, 409)
}

async function audit(sql: SQL, room: Room, user: Identity, action: string, details = {}) {
	await sql`INSERT INTO project_audit_events (project_id, actor_user_id, event_type, details)
		VALUES (${room.project_id}, ${user.userId}, ${action}, ${JSON.stringify(details)}::text::jsonb)`
}

export async function handleRoom(sql: SQL, req: Request, part: string, room: Room, user: Identity, input: Record<string, unknown>) {
	const id = room.project_id
	if (req.method === "GET") {
		if (part === "") return viewRoom(sql, req, room, user)
		if (part === "scope" && (room.role === "business" || room.role === "client")) {
			return jsonResponse(req, await latestScope(sql, id))
		}
		return
	}
	if (part === "scope/accept" && req.method === "POST") {
		if (room.role !== "client") return jsonResponse(req, { error: "Client membership required" }, 403)
		const { revision, hash } = input
		if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 1 || typeof hash !== "string") return jsonResponse(req, { error: "Revision and hash are required" }, 400)
		const accepted = await sql.begin(async (tx) => {
			await tx`SELECT project_id FROM projects WHERE project_id = ${id} FOR UPDATE`
			const [result] = await tx`UPDATE project_scope_revisions r SET accepted_by = ${user.userId}, accepted_at = COALESCE(r.accepted_at, now())
				WHERE r.project_id = ${id} AND r.revision = ${revision} AND r.scope_hash = ${hash}
				AND (r.accepted_by IS NULL OR r.accepted_by = ${user.userId})
				AND r.revision = (SELECT MAX(current.revision) FROM project_scope_revisions current WHERE current.project_id = r.project_id)
				RETURNING r.scope_hash`
			if (result) await audit(tx, room, user, "scope_accepted", { revision, hash })
			return Boolean(result)
		})
		return accepted ? jsonResponse(req, { accepted, hash }) : jsonResponse(req, { error: "Scope revision unavailable" }, 409)
	}
	if (room.role !== "business") return jsonResponse(req, { error: "Business membership required" }, 403)
	if (part === "scope" && req.method === "POST") {
		const scope = normalizeScope(input.scope)
		if (!scope) return jsonResponse(req, { error: "Invalid project scope" }, 400)
		const hash = sha256Hex(scope)
		const revision = await sql.begin(async (tx) => {
			const [project] = await tx`SELECT status FROM projects WHERE project_id = ${id} FOR UPDATE`
			if (project?.status !== "draft") return null
			const [next] = await tx`SELECT COALESCE(MAX(revision), 0) + 1 AS revision FROM project_scope_revisions WHERE project_id = ${id}`
			await tx`INSERT INTO project_scope_revisions (project_id, revision, scope_hash, scope, created_by)
				VALUES (${id}, ${next.revision}, ${hash}, ${JSON.stringify(scope)}::text::jsonb, ${user.userId})`
			await audit(tx, room, user, "scope_created", { revision: next.revision, hash })
			return next.revision
		})
		return revision ? jsonResponse(req, { revision, hash }, 201) : jsonResponse(req, { error: "Room is no longer a draft" }, 409)
	}
	if (part === "activate" && req.method === "POST") return activateRoom(sql, req, room, user, input.chainProjectId)
	if (part === "invitations" && req.method === "POST") {
		const email = text(input.email).toLowerCase()
		const role = input.role
		if (!/^[^@\s]+@[^@\s]+$/.test(email) || email.length > 254 || email === user.email ||
			(role !== "client" && role !== "provider" && role !== "arbiter")) {
			return jsonResponse(req, { error: "Valid invited email and role are required" }, 400)
		}
		if (room.status !== "draft") return jsonResponse(req, { error: "Send invitations while the room is a draft" }, 409)
		const token = randomBytes(32).toString("base64url")
		const [invite] = await sql`INSERT INTO project_invitations (project_id, email, role, token_hash, expires_at)
			VALUES (${id}, ${email}, ${role}, ${sha256Hex(token)}, now() + interval '7 days')
			ON CONFLICT (project_id, email, role) DO UPDATE SET token_hash = EXCLUDED.token_hash,
				expires_at = EXCLUDED.expires_at, revoked_at = NULL
			WHERE project_invitations.accepted_at IS NULL RETURNING invitation_id`
		if (!invite) return jsonResponse(req, { error: "This invitation was already accepted" }, 409)
		try {
			await sendMail(email, "Invitación a un proyecto de Adenda", `Abre este enlace para entrar al proyecto: ${appOrigin}/invite?token=${token}`)
		} catch {
			return jsonResponse(req, { error: "Email delivery failed. Try sending the invitation again." }, 503)
		}
		await audit(sql, room, user, "invitation_created", { email, role })
		return jsonResponse(req, { invitationId: invite.invitation_id }, 201)
	}
	if (req.method === "DELETE" && part.startsWith("members/")) {
		const target = part.slice("members/".length)
		if (!isUuid(target)) return jsonResponse(req, { error: "Invalid member ID" }, 400)
		const draft = await sql.begin(async (tx) => {
			const [project] = await tx`SELECT status FROM projects WHERE project_id = ${id} FOR UPDATE`
			if (project?.status !== "draft") return false
			const [updated] = await tx`UPDATE project_memberships SET status = 'revoked' WHERE project_id = ${id}
				AND user_id = ${target} AND role <> 'business' AND status = 'active' RETURNING user_id, role`
			if (updated?.role === "arbiter") await tx`UPDATE projects SET arbiter_user_id = NULL WHERE project_id = ${id}`
			if (updated) await audit(tx, room, user, "member_revoked", { userId: target })
			return true
		})
		if (!draft) return jsonResponse(req, { error: "Members cannot be removed after the room is activated" }, 409)
		return new Response(null, { status: 204 })
	}
}
