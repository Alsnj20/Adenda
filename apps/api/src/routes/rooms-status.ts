import type { SQL } from "bun"
import { Hono } from "hono"
import { getBundle } from "../db/repo-projects"
import type { DisputeLog, OnChainSnapshot } from "../db/types"
import { type AppEnv, isUuid, readJsonBody, str } from "../http/context"
import { fetchOnChainSnapshot } from "../services/chain"
import { audit, contractId, getRoom } from "./rooms-helpers"

export type SnapshotFetcher = (
	pid: number | string,
	contractIdOverride?: string,
) => Promise<OnChainSnapshot | null>

export interface StatusRouteDeps {
	fetchSnapshot?: SnapshotFetcher
}

const MAX_REASON = 500

/**
 * Backend ids (as strings) with an open dispute: the latest dispute/resolve
 * log entry for the node is a `dispute` with no later `resolve`.
 */
export function openDisputeNids(disputes: DisputeLog[]): Set<string> {
	const latest = new Map<string, { id: number; action: string }>()
	for (const entry of disputes) {
		const key = String(entry.nid)
		const current = latest.get(key)
		if (!current || entry.id > current.id) {
			latest.set(key, { id: entry.id, action: entry.action })
		}
	}
	const open = new Set<string>()
	for (const [nid, entry] of latest) {
		if (entry.action === "dispute") open.add(nid)
	}
	return open
}

export function createRoomStatusRoutes(
	sql: SQL,
	deps: StatusRouteDeps = {},
): Hono<AppEnv> {
	const app = new Hono<AppEnv>()
	const fetchSnapshot = deps.fetchSnapshot ?? fetchOnChainSnapshot

	app.patch("/api/rooms/:id/status", async (c) => {
		const id = c.req.param("id")
		if (!isUuid(id)) return c.json({ error: "Not found" }, 404)
		const user = c.get("user")
		const room = await getRoom(sql, user, id)
		if (!room || (room.contract_id && room.contract_id !== contractId())) {
			return c.json({ error: "Room not found" }, 404)
		}
		if (room.role !== "business") {
			return c.json({ error: "Business membership required" }, 403)
		}
		const input = await readJsonBody(c, true)
		const target = str(input.status)
		if (target !== "paused" && target !== "active") {
			return c.json({ error: "Status must be paused or active" }, 400)
		}
		const reason = str(input.reason)
		if (!reason || reason.length > MAX_REASON) {
			return c.json(
				{ error: "A reason of up to 500 characters is required" },
				400,
			)
		}
		if (target === room.status) {
			return c.json({ error: `Room is already ${target}` }, 409)
		}
		if (target === "paused") {
			if (room.status !== "active") {
				return c.json(
					{
						error: "Only active rooms can be paused",
						code: "invalid_transition",
					},
					409,
				)
			}
			if (!room.chain_project_id || !room.contract_id) {
				return c.json({ error: "Room is not linked to a Stellar project" }, 409)
			}
			const snapshot = await fetchSnapshot(
				room.chain_project_id,
				room.contract_id,
			)
			if (!snapshot?.dashboard?.nodes) {
				return c.json({ error: "Stellar state unavailable" }, 503)
			}
			const bundle = await getBundle(
				sql,
				Number(room.metadata_pid),
				Number(room.chain_project_id),
			)
			const open = openDisputeNids(bundle.disputes)
			const nodes = snapshot.dashboard.nodes
			const releaseFirst = nodes
				.filter((node) => node.status === "Approved")
				.map((node) => String(node.id))
			if (releaseFirst.length > 0) {
				return c.json(
					{
						error:
							"Release approved nodes before pausing (1-click release_batch, then retry)",
						code: "release_first",
						releaseFirst,
					},
					409,
				)
			}
			const disputeRequired = nodes
				.filter(
					(node) => node.status === "Delivered" && !open.has(String(node.id)),
				)
				.map((node) => String(node.id))
			if (disputeRequired.length > 0) {
				return c.json(
					{
						error:
							"Delivered nodes hold funds: open a dispute for each one before pausing",
						code: "dispute_required",
						disputeRequired,
					},
					409,
				)
			}
			const [updated] = await sql<{ project_id: string }[]>`
				UPDATE projects SET status = 'paused'
				WHERE project_id = ${id} AND status = 'active'
				RETURNING project_id`
			if (!updated) {
				return c.json(
					{
						error: "Room status changed during request",
						code: "invalid_transition",
					},
					409,
				)
			}
			await audit(sql, room, user, "room_paused", { reason })
			return c.json({ ok: true, status: "paused" })
		}
		if (room.status !== "paused") {
			return c.json(
				{
					error: "Only paused rooms can be resumed",
					code: "invalid_transition",
				},
				409,
			)
		}
		const [updated] = await sql<{ project_id: string }[]>`
			UPDATE projects SET status = 'active'
			WHERE project_id = ${id} AND status = 'paused'
			RETURNING project_id`
		if (!updated) {
			return c.json(
				{
					error: "Room status changed during request",
					code: "invalid_transition",
				},
				409,
			)
		}
		await audit(sql, room, user, "room_resumed", { reason })
		return c.json({ ok: true, status: "active" })
	})

	return app
}
