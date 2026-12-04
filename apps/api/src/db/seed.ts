import type { SQL } from "bun"
import { sha256Hex } from "../lib/hash"
import { createPgPool, runMigrations } from "./index"
import { upsertAmendment, upsertNode } from "./repo-nodes"
import { upsertProject } from "./repo-projects"

export const CANONICAL_SEED_PROJECTS = [
	{
		pid: 1,
		name: "AndesTech — Portal Minero",
		client: "Minera del Sur S.A.",
		description:
			"Plataforma de monitoreo operativo y reportería en tiempo real para faenas mineras.",
		nodes: [
			{
				nid: 1,
				title: "Datos",
				description:
					"Ingesta ETL, modelo de telemetría y API de consultas ($4,000).",
			},
			{
				nid: 2,
				title: "Diseño UI",
				description:
					"Sistema de diseño y pantallas operativas del portal ($3,000).",
			},
			{
				nid: 3,
				title: "Auditoría",
				description:
					"Auditoría de seguridad, pruebas de carga y QA integral ($3,000).",
			},
			{
				nid: 4,
				title: "Redacción",
				description:
					"Manual operativo y documentación técnica independiente ($1,500).",
			},
		],
		amendments: [
			{
				aid: 1,
				title: "Adenda #1 · v1→v2 — Módulo reportes PDF",
				rationale:
					"El cliente solicita agregar exportación de reportes PDF regulatorios con impacto en Datos (+$1,000), Diseño UI (+$600) y Auditoría (+$400).",
			},
		],
	},
	{
		pid: 2,
		name: "SolarGrid — Parque Fotovoltaico Atacama",
		client: "Energía Atacama SpA",
		description:
			"Ingeniería eléctrica, montaje de inversores y certificación SEC para planta solar de 12 MW en Atacama.",
		nodes: [
			{
				nid: 1,
				title: "Ingeniería Eléctrica",
				description:
					"Diseño unilineal, estudio de cortocircuito y planos de interconexión.",
			},
			{
				nid: 2,
				title: "Inversores y Montaje",
				description:
					"Suministro e instalación de inversores trifásicos y tableros DC/AC.",
			},
			{
				nid: 3,
				title: "Certificación SEC",
				description:
					"Pruebas de puesta en servicio e inscripción TE4 ante la SEC.",
			},
		],
		amendments: [
			{
				aid: 1,
				title: "Adenda #1 · Ampliación Subestación +$2,500",
				rationale:
					"Ampliación de celda de media tensión y protecciones adicionales en la subestación (+$2,500 USDC).",
			},
		],
	},
	{
		pid: 3,
		name: "BioLab — Plataforma Genómica",
		client: "BioLab Diagnostics S.A.",
		description:
			"Pipeline de secuenciación NGS, análisis bioinformático con IA y validación clínica certificada.",
		nodes: [
			{
				nid: 1,
				title: "Secuenciación NGS",
				description:
					"Ingesta de lecturas FASTQ, control de calidad y alineamiento de genoma.",
			},
			{
				nid: 2,
				title: "Pipeline IA",
				description:
					"Modelo de clasificación de variantes patogénicas y panel de interpretación.",
			},
			{
				nid: 3,
				title: "Validación Clínica",
				description:
					"Validación cruzada con cohortes de referencia y auditoría de trazabilidad.",
			},
		],
		amendments: [],
	},
	{
		pid: 4,
		name: "AgroChain — Trazabilidad Café",
		client: "Cooperativa Cafetalera Andina",
		description:
			"Red de sensores IoT en fincas de origen, registro inmutable en Soroban y aplicación móvil para exportadores.",
		nodes: [
			{
				nid: 1,
				title: "Sensores IoT",
				description:
					"Despliegue de nodos de humedad, temperatura y geolocalización de lotes.",
			},
			{
				nid: 2,
				title: "Backend Soroban",
				description:
					"Indexación de eventos de cosecha, certificaciones de origen y API REST.",
			},
			{
				nid: 3,
				title: "App Móvil",
				description:
					"Aplicación para productores y compradores con escaneo QR de lotes.",
			},
		],
		amendments: [],
	},
]

// ---------------------------------------------------------------------------
// Rooms demo seed (off-chain rows only, linked to testnet chain pid 1).
//
// First OTP login MUST use these exact emails: the seed pre-creates both the
// better-auth `"user"` row and the `app_users` row with a shared id, so the
// emailOTP flow reuses the user (lookup by email) and requireSession's
// `ON CONFLICT (auth_user_id)` upsert lands on the same app_users row.
// ---------------------------------------------------------------------------

export const ROOM_SEED_CONTRACT =
	"CA27ZF2HGA43YQ3DFD3TXWSEQ4ZYMQ6WZGMYHVNZQT3IGHSYJ3ZKJOYL"
export const ROOM_SEED_CHAIN_PID = 1
export const ROOM_SEED_NAME = "Sala demo — Portal Minero (testnet pid 1)"

export type RoomSeedRole = "business" | "client" | "provider" | "arbiter"

export const ROOM_SEED_USERS: {
	key: string
	email: string
	name: string
	role: RoomSeedRole
}[] = [
	{
		key: "owner",
		email: "negocio@adenda.local",
		name: "Negocio Demo",
		role: "business",
	},
	{
		key: "client",
		email: "cliente@adenda.local",
		name: "Cliente Demo",
		role: "client",
	},
	{
		key: "provider",
		email: "proveedor@adenda.local",
		name: "Proveedor Demo",
		role: "provider",
	},
	{
		key: "arbiter",
		email: "arbitro@adenda.local",
		name: "Árbitro Demo",
		role: "arbiter",
	},
]

const SEED_AUTH_ID_PREFIX = "seed-"

/** Lowercases/trims; returns null for anything that is not a plausible email (skipped, never inserted). */
export function normalizeSeedEmail(raw: unknown): string | null {
	if (typeof raw !== "string") return null
	const email = raw.trim().toLowerCase()
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320)
		return null
	return email
}

export interface RoomSeedCounts {
	created: Record<string, number>
	skipped: Record<string, number>
}

function tally(
	counts: RoomSeedCounts,
	table: string,
	wasCreated: boolean,
): void {
	const bucket = wasCreated ? counts.created : counts.skipped
	bucket[table] = (bucket[table] ?? 0) + 1
}

/**
 * Idempotent rooms demo seed. Safe to run N times: every write is an
 * existence check or ON CONFLICT DO NOTHING/UPDATE, so re-runs only log
 * "skipped". Returns per-table created/skipped counts.
 *
 * Pid asymmetry (mirrors what the rooms endpoints read):
 * - dispute_logs rows use the room's negative metadata_pid (rooms bundle
 *   endpoint calls getBundle(metadata_pid, chainPid)).
 * - bell_deposits rows use the chain pid 1 (deposits endpoint calls
 *   listBellDeposits(chainPid, contract)).
 */
export async function seedRooms(sql: SQL): Promise<RoomSeedCounts> {
	const counts: RoomSeedCounts = { created: {}, skipped: {} }

	const userIds = new Map<string, string>()
	for (const demo of ROOM_SEED_USERS) {
		const email = normalizeSeedEmail(demo.email)
		if (!email) {
			tally(counts, "app_users", false)
			continue
		}
		const authId = `${SEED_AUTH_ID_PREFIX}${demo.key}`
		const existing = await sql<{ user_id: string }[]>`
			SELECT user_id FROM app_users WHERE auth_user_id = ${authId} OR lower(email) = ${email} LIMIT 1`
		await sql`INSERT INTO "user" (id, name, email, "emailVerified")
			VALUES (${authId}, ${demo.name}, ${email}, true)
			ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, "emailVerified" = true`
		const [first] = existing
		if (first) {
			userIds.set(demo.key, first.user_id)
			tally(counts, "app_users", false)
			tally(counts, '"user"', false)
			continue
		}
		const [created] = await sql<{ user_id: string }[]>`
			INSERT INTO app_users (auth_user_id, email, display_name)
			VALUES (${authId}, ${email}, ${demo.name})
			ON CONFLICT (auth_user_id) DO NOTHING
			RETURNING user_id`
		if (created) {
			userIds.set(demo.key, created.user_id)
			tally(counts, "app_users", true)
			tally(counts, '"user"', true)
		} else {
			const [row] = await sql<{ user_id: string }[]>`
				SELECT user_id FROM app_users WHERE lower(email) = ${email} LIMIT 1`
			if (row) {
				userIds.set(demo.key, row.user_id)
				tally(counts, "app_users", false)
				tally(counts, '"user"', false)
			}
		}
	}

	const ownerId = userIds.get("owner")
	if (!ownerId) throw new Error("[adenda-seed] rooms seed needs the owner user")

	const bizBefore = await sql<{ n: string }[]>`
		SELECT COUNT(*)::text AS n FROM business_accounts WHERE user_id = ${ownerId} AND status = 'approved'`
	await sql`
		INSERT INTO business_accounts (user_id, status, reviewed_at)
		VALUES (${ownerId}, 'approved', now())
		ON CONFLICT (user_id) DO UPDATE SET status = 'approved', reviewed_at = now()`
	tally(counts, "business_accounts", bizBefore[0]?.n === "0")

	const [room] = await sql<{ project_id: string; metadata_pid: string }[]>`
		SELECT project_id, metadata_pid::text AS metadata_pid FROM projects
		WHERE chain_network = 'testnet' AND contract_id = ${ROOM_SEED_CONTRACT} AND chain_project_id = ${ROOM_SEED_CHAIN_PID}
		LIMIT 1`
	let projectId = room?.project_id ?? null
	let metadataPid = room ? Number(room.metadata_pid) : NaN
	if (!projectId) {
		const [created] = await sql<{ project_id: string; metadata_pid: string }[]>`
			INSERT INTO projects (name, business_user_id, chain_network, contract_id, chain_project_id, status)
			VALUES (${ROOM_SEED_NAME}, ${ownerId}, 'testnet', ${ROOM_SEED_CONTRACT}, ${ROOM_SEED_CHAIN_PID}, 'active')
			ON CONFLICT DO NOTHING
			RETURNING project_id, metadata_pid::text AS metadata_pid`
		if (created) {
			projectId = created.project_id
			metadataPid = Number(created.metadata_pid)
			tally(counts, "projects", true)
		} else {
			const [retry] = await sql<{ project_id: string; metadata_pid: string }[]>`
				SELECT project_id, metadata_pid::text AS metadata_pid FROM projects
				WHERE chain_network = 'testnet' AND contract_id = ${ROOM_SEED_CONTRACT} AND chain_project_id = ${ROOM_SEED_CHAIN_PID}
				LIMIT 1`
			if (!retry) {
				throw new Error("seed: expected existing project row for room seed")
			}
			projectId = retry.project_id
			metadataPid = Number(retry.metadata_pid)
			tally(counts, "projects", false)
		}
	} else {
		tally(counts, "projects", false)
	}

	// Metadata namespace for the room (bundle/disputes read by metadata_pid).
	const metaBefore = await sql<{ n: string }[]>`
		SELECT COUNT(*)::text AS n FROM projects_meta WHERE pid = ${metadataPid}`
	if (metaBefore[0]?.n === "0") {
		await upsertProject(sql, {
			pid: metadataPid,
			name: ROOM_SEED_NAME,
			client: ROOM_SEED_USERS[1]?.email ?? "",
			description: "Sala demo vinculada al proyecto on-chain pid 1 en testnet.",
		})
		tally(counts, "projects_meta", true)
	} else {
		tally(counts, "projects_meta", false)
	}
	const nodeBefore = await sql<{ n: string }[]>`
		SELECT COUNT(*)::text AS n FROM nodes_meta WHERE pid = ${metadataPid} AND nid = 1`
	if (nodeBefore[0]?.n === "0") {
		await upsertNode(sql, {
			pid: metadataPid,
			nid: 1,
			title: "Entregable demo #1",
			description: "Datos de telemetría del portal minero.",
			evidenceURIs: [],
		})
		tally(counts, "nodes_meta", true)
	} else {
		tally(counts, "nodes_meta", false)
	}

	for (const demo of ROOM_SEED_USERS) {
		const userId = userIds.get(demo.key)
		if (!userId) continue
		const had = await sql<{ n: string }[]>`
			SELECT COUNT(*)::text AS n FROM project_memberships
			WHERE project_id = ${projectId} AND user_id = ${userId}`
		if (had[0]?.n === "0") {
			await sql`INSERT INTO project_memberships (project_id, user_id, role, status)
				VALUES (${projectId}, ${userId}, ${demo.role}, 'active')
				ON CONFLICT (project_id, user_id) DO NOTHING`
			tally(counts, "project_memberships", true)
		} else {
			tally(counts, "project_memberships", false)
		}
	}

	const auditBefore = await sql<{ n: string }[]>`
		SELECT COUNT(*)::text AS n FROM project_audit_events
		WHERE project_id = ${projectId} AND event_type = 'room_created'`
	if (auditBefore[0]?.n === "0") {
		await sql`INSERT INTO project_audit_events (project_id, actor_user_id, event_type, details)
			VALUES (${projectId}, ${ownerId}, 'room_created', '{"seed": true}'::jsonb)`
		tally(counts, "project_audit_events", true)
	} else {
		tally(counts, "project_audit_events", false)
	}

	const disputeBefore = await sql<{ n: string }[]>`
		SELECT COUNT(*)::text AS n FROM dispute_logs
		WHERE pid = ${metadataPid} AND nid = 1 AND action = 'dispute' AND stellar_tx_hash = 'seed-dispute-tx-1'`
	if (disputeBefore[0]?.n === "0") {
		await sql`INSERT INTO dispute_logs (pid, nid, actor, action, note, evidence_uri, evidence_hash, stellar_tx_hash)
			VALUES (${metadataPid}, 1, ${ROOM_SEED_USERS[1]?.email}, 'dispute',
				'Muestra de disputa: el cliente observa diferencias en el reporte de telemetría.',
				'', ${sha256Hex({ seed: "dispute-1" })}, 'seed-dispute-tx-1')
			ON CONFLICT (pid, nid, action, stellar_tx_hash) WHERE stellar_tx_hash IS NOT NULL DO NOTHING`
		tally(counts, "dispute_logs", true)
	} else {
		tally(counts, "dispute_logs", false)
	}

	const depositBefore = await sql<{ n: string }[]>`
		SELECT COUNT(*)::text AS n FROM bell_deposits
		WHERE network = 'testnet' AND contract_id = ${ROOM_SEED_CONTRACT} AND event_id = 'seed-deposit-room1'`
	if (depositBefore[0]?.n === "0") {
		await sql`INSERT INTO bell_deposits
				(network, contract_id, event_id, tx_hash, transaction_hash, ledger, pid, aid, mux_id, sender, amount_stroops, verified, receipt_id, status)
			VALUES ('testnet', ${ROOM_SEED_CONTRACT}, 'seed-deposit-room1', 'seed-tx-room1', 'seed-tx-room1',
				100000, ${ROOM_SEED_CHAIN_PID}, 1, 'seed-mux-1', 'GSEEDDEMOFUNDERXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX', 10000000,
				true, ${"ab".repeat(32)}, 'detected')
			ON CONFLICT DO NOTHING`
		tally(counts, "bell_deposits", true)
	} else {
		tally(counts, "bell_deposits", false)
	}

	return counts
}

export async function seedAll(
	sql: SQL,
): Promise<{ metas: number; rooms: RoomSeedCounts }> {
	let metas = 0
	for (const p of CANONICAL_SEED_PROJECTS) {
		await upsertProject(sql, {
			pid: p.pid,
			name: p.name,
			client: p.client,
			description: p.description,
		})
		metas += 1
		for (const n of p.nodes) {
			await upsertNode(sql, {
				pid: p.pid,
				nid: n.nid,
				title: n.title,
				description: n.description,
				evidenceURIs: [],
			})
		}
		for (const a of p.amendments) {
			await upsertAmendment(sql, {
				pid: p.pid,
				aid: a.aid,
				title: a.title,
				rationale: a.rationale,
			})
		}
	}
	const rooms = await seedRooms(sql)
	return { metas, rooms }
}

if (import.meta.main) {
	const sql = createPgPool()
	await runMigrations(sql)
	const { metas, rooms } = await seedAll(sql)
	await sql.close()
	const created = Object.values(rooms.created).reduce((a, b) => a + b, 0)
	const skipped = Object.values(rooms.skipped).reduce((a, b) => a + b, 0)
	console.log(`[adenda-seed] seeded ${metas} demo projects (metas)`)
	console.log(`[adenda-seed] rooms: created=${created} skipped=${skipped}`)
	console.log(
		`[adenda-seed] rooms created detail: ${JSON.stringify(rooms.created)}`,
	)
	console.log(
		`[adenda-seed] rooms skipped detail: ${JSON.stringify(rooms.skipped)}`,
	)
	console.log(
		`[adenda-seed] demo logins (OTP, use exact emails): ${ROOM_SEED_USERS.map((u) => `${u.role}=${u.email}`).join(" ")}`,
	)
}
