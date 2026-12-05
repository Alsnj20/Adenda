import type { SQL } from "bun"
import type { Context } from "hono"
import { insertDispute, listBellDeposits } from "../db/repo-disputes"
import { upsertAmendment, upsertNode } from "../db/repo-nodes"
import { getBundle, upsertProject } from "../db/repo-projects"
import { type Identity, integerId, isDisputeAction, str } from "../http/context"
import { handleReportPdf } from "../http/report-pdf"
import { sha256Hex } from "../lib/hash"
import { confirmedNodeEvent, fetchOnChainSnapshot } from "../services/chain"
import type { Role, Room } from "./rooms-helpers"
import { buildRoomView } from "./rooms-view"

async function upsertNodeIfMissing(sql: SQL, pid: number, nid: number) {
	await sql`INSERT INTO nodes_meta (pid, nid, title, meta_hash)
		VALUES (${pid}, ${nid}, ${`Entregable #${nid}`}, ${sha256Hex({ pid, nid })}) ON CONFLICT (pid, nid) DO NOTHING`
}

export async function handleRoomActions(
	sql: SQL,
	c: Context,
	room: Room,
	path: string,
	user: Identity,
	input: Record<string, unknown>,
): Promise<Response | undefined> {
	const { chain_project_id: pid, contract_id: contract, role } = room
	if (!pid || !contract) return
	const full = role === "business" || role === "client"
	const numericPid = Number(pid)
	// Off-chain pause: while paused, initiation endpoints stay blocked so no
	// new on-chain activity is recorded. Reads (GET bundle/deposits and the
	// report generator, which only renders) stay open.
	if (
		room.status === "paused" &&
		!(c.req.method === "GET" || path === "report.pdf")
	) {
		return c.json(
			{ error: "Room is paused; resume it to record new activity" },
			409,
		)
	}

	if (c.req.method === "GET" && path === "bundle") {
		const bundle = await getBundle(sql, Number(room.metadata_pid), numericPid)
		if (full) return c.json(bundle)
		if (role !== "provider")
			return c.json({ error: "Room member access is restricted" }, 403)
		const view = await buildRoomView(sql, room, user)
		const own = new Set(
			view.deliverables
				.filter(
					(node) => "description" in node && node.description !== undefined,
				)
				.map((node) => node.id),
		)
		return c.json({
			...bundle,
			nodes: bundle.nodes.filter((node) => own.has(String(node.nid))),
			amendments: [],
			disputes: bundle.disputes.filter((log) => own.has(String(log.nid))),
		})
	}
	if (
		path === "report.pdf" &&
		(c.req.method === "GET" || c.req.method === "POST")
	) {
		if (!full) return c.json({ error: "Client or business role required" }, 403)
		return handleReportPdf(
			sql,
			c,
			numericPid,
			contract,
			Number(room.metadata_pid),
		)
	}
	if (path === "deposits") {
		if (!full) return c.json({ error: "Client or business role required" }, 403)
		if (c.req.method !== "GET")
			return c.json(
				{ error: "Deposits are recorded by the Stellar indexer" },
				405,
			)
		return c.json({
			deposits: await listBellDeposits(sql, numericPid, contract),
		})
	}

	const dispute = path.match(/^nodes\/(\d+)\/disputes$/)
	if (dispute && c.req.method === "POST") {
		const [, nid] = dispute
		const action = input.action
		const note = str(input.note)
		const evidenceUri = str(input.evidenceUri)
		const txHash = str(input.txHash).toLowerCase()
		if (
			!integerId(nid) ||
			!isDisputeAction(action) ||
			!note ||
			note.length > 5000 ||
			evidenceUri.length > 2048 ||
			!/^[0-9a-f]{64}$/.test(txHash)
		) {
			return c.json(
				{ error: "Action, note and confirmed transaction hash are required" },
				400,
			)
		}
		const roles: Record<typeof action, Role[]> = {
			deliver: ["provider", "business"],
			dispute: ["client"],
			resolve: ["arbiter"],
		}
		if (!role || !roles[action].includes(role))
			return c.json({ error: "Role cannot perform this action" }, 403)
		const snapshot = await fetchOnChainSnapshot(pid, contract)
		if (!snapshot?.project || !snapshot.dashboard?.nodes)
			return c.json({ error: "Stellar state unavailable" }, 503)
		const node = snapshot.dashboard.nodes.find(
			(entry) => String(entry.id) === nid,
		)
		if (!node) return c.json({ error: "Deliverable not found" }, 404)
		const actor =
			action === "deliver"
				? node.payee
				: action === "dispute"
					? snapshot.project.funder
					: snapshot.project.arbiter
		if (!actor || !user.wallets.includes(actor))
			return c.json(
				{ error: "A linked wallet for this Stellar role is required" },
				403,
			)
		const eventType = {
			deliver: "delivery_submitted",
			dispute: "node_disputed",
			resolve: "dispute_resolved",
		}[action]
		let event: Record<string, unknown> | null
		try {
			event = await confirmedNodeEvent(txHash, contract, pid, nid, eventType)
		} catch {
			return c.json({ error: "Stellar transaction unavailable" }, 503)
		}
		if (!event)
			return c.json(
				{ error: "No matching Stellar event in this transaction" },
				409,
			)
		const metadataPid = Number(room.metadata_pid)
		const evidenceHash = sha256Hex({
			pid: numericPid,
			nid: Number(nid),
			actor,
			action,
			note,
			evidenceUri,
		})
		if (
			action !== "resolve" &&
			(!(event.evidence_hash instanceof Uint8Array) ||
				Buffer.from(event.evidence_hash).toString("hex") !== evidenceHash)
		) {
			return c.json(
				{ error: "Evidence does not match the confirmed Stellar event" },
				409,
			)
		}
		await upsertNodeIfMissing(sql, metadataPid, Number(nid))
		const logged = await insertDispute(sql, {
			pid: metadataPid,
			nid: Number(nid),
			actor,
			action,
			note,
			evidenceUri,
			stellarTxHash: txHash,
		})
		return c.json({ ok: true, dispute: { ...logged, pid: numericPid } }, 201)
	}

	const meta = path.match(/^(meta|nodes\/(\d+)|amendments\/(\d+))$/)
	if (meta && c.req.method === "PUT") {
		if (role !== "business")
			return c.json({ error: "Business role required" }, 403)
		const snapshot = await fetchOnChainSnapshot(pid, contract)
		if (!snapshot?.project || !snapshot.dashboard?.nodes)
			return c.json({ error: "Stellar state unavailable" }, 503)
		if (
			!snapshot.project.admin ||
			!user.wallets.includes(snapshot.project.admin) ||
			room.status !== "active"
		) {
			return c.json(
				{
					error: "An active room and linked Stellar project admin are required",
				},
				403,
			)
		}
		if (path === "meta") {
			const client = str(input.client)
			if (!client) return c.json({ error: "Client name is required" }, 400)
			const project = await upsertProject(sql, {
				pid: Number(room.metadata_pid),
				name: room.name,
				client,
				description: str(input.description),
				metaHash: snapshot.project.meta_hash,
			})
			return c.json({ ok: true, project: { ...project, pid: numericPid } })
		}
		const title = str(input.title)
		const [, , nid, aid] = meta
		if (!title) return c.json({ error: "Title is required" }, 400)
		if (
			integerId(nid) &&
			snapshot.dashboard.nodes.some((node) => String(node.id) === nid)
		) {
			const node = await upsertNode(sql, {
				pid: Number(room.metadata_pid),
				nid: Number(nid),
				title,
				description: str(input.description),
			})
			return c.json({ ok: true, node: { ...node, pid: numericPid } })
		}
		if (
			integerId(aid) &&
			Number(aid) <= Number(snapshot.project.amendment_count ?? 0)
		) {
			const amendment = await upsertAmendment(sql, {
				pid: Number(room.metadata_pid),
				aid: Number(aid),
				title,
				rationale: str(input.rationale),
			})
			return c.json({ ok: true, amendment: { ...amendment, pid: numericPid } })
		}
		return c.json({ error: "Stellar record not found" }, 404)
	}
}
