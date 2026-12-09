#!/usr/bin/env bun
/**
 * Seed the canonical AndesTech "Portal Minero" project on Stellar Testnet
 * with a real Bell CAP-84 (W…) Push + Claim genesis deposit ($11,500 USDC).
 *
 * Usage:
 *   bun run apps/scripts/chain/seed-andes.ts
 */

import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { StrKey } from "../../app-lib/sdk.ts"

const __dirname = dirname(fileURLToPath(import.meta.url))
const APPS_DIR = resolve(__dirname, "../..")
const ENV_PATH = resolve(APPS_DIR, "app/.env")
const CONTRACT_JSON_PATH = resolve(APPS_DIR, "target/adenda.contract.json")

function parseEnvFile(path: string): Record<string, string> {
	if (!existsSync(path)) return {}
	const out: Record<string, string> = {}
	const content = readFileSync(path, "utf8")
	for (const rawLine of content.split(/\r?\n/)) {
		const line = rawLine.trim()
		if (!line || line.startsWith("#")) continue
		const eq = line.indexOf("=")
		if (eq === -1) continue
		const key = line.slice(0, eq).trim()
		let val = line.slice(eq + 1).trim()
		if (
			(val.startsWith('"') && val.endsWith('"')) ||
			(val.startsWith("'") && val.endsWith("'"))
		) {
			val = val.slice(1, -1)
		}
		out[key] = val
	}
	return out
}

// Live Testnet contracts. Env (or target/adenda.contract.json) wins; these
// defaults keep a bare run pointed at the current deployment. Update both
// here AND the compose defaults when contracts are re-deployed.
const LIVE_ADENDA_CONTRACT_ID =
	"CA27ZF2HGA43YQ3DFD3TXWSEQ4ZYMQ6WZGMYHVNZQT3IGHSYJ3ZKJOYL"
const LIVE_USDC_CONTRACT_ID =
	"CCVLCJ5EGACGETHTLR6QXXGQMJIRYDWHDYIY6WOHOBQE23EBR2KWHSPQ"

function loadConfig() {
	const fileEnv = parseEnvFile(ENV_PATH)
	const contractJson: {
		contractId?: string
		usdcContractId?: string
		network?: string
	} = existsSync(CONTRACT_JSON_PATH)
		? (JSON.parse(readFileSync(CONTRACT_JSON_PATH, "utf8")) as {
				contractId?: string
				usdcContractId?: string
				network?: string
			})
		: {}

	const get = (key: string, fallback = ""): string =>
		process.env[key] || fileEnv[key] || fallback

	const adendaContractId = get(
		"PUBLIC_ADENDA_CONTRACT_ID",
		contractJson.contractId || LIVE_ADENDA_CONTRACT_ID,
	)
	const usdcContractId = get(
		"PUBLIC_USDC_CONTRACT_ID",
		contractJson.usdcContractId || LIVE_USDC_CONTRACT_ID,
	)
	const network = get(
		"PUBLIC_STELLAR_NETWORK",
		contractJson.network || "testnet",
	).toLowerCase()

	const accounts = {
		pm: get("PUBLIC_DEMO_PM"),
		cliente: get("PUBLIC_DEMO_CLIENTE"),
		datos: get("PUBLIC_DEMO_DATOS"),
		diseno: get("PUBLIC_DEMO_DISENO"),
		auditoria: get("PUBLIC_DEMO_AUDITORIA"),
		redaccion: get("PUBLIC_DEMO_REDACCION"),
	}

	if (!adendaContractId) {
		throw new Error(
			`Missing PUBLIC_ADENDA_CONTRACT_ID in ${ENV_PATH} or ${CONTRACT_JSON_PATH}`,
		)
	}
	if (!usdcContractId) {
		throw new Error(
			`Missing PUBLIC_USDC_CONTRACT_ID in ${ENV_PATH} or ${CONTRACT_JSON_PATH}`,
		)
	}
	for (const [role, addr] of Object.entries(accounts)) {
		if (!addr) {
			throw new Error(
				`Missing PUBLIC_DEMO_${role.toUpperCase()} in ${ENV_PATH}`,
			)
		}
	}

	return { adendaContractId, usdcContractId, network, accounts }
}

function deriveMuxedContractAddress(
	contractId: string,
	pid: bigint,
	aid: bigint,
): string {
	const muxId = (pid << 32n) | (aid & 0xffffffffn)
	const contractBytes = StrKey.decodeContract(contractId)
	const payload = new Uint8Array(40)
	payload.set(contractBytes, 0)
	new DataView(
		payload.buffer,
		payload.byteOffset,
		payload.byteLength,
	).setBigUint64(32, muxId, false)
	return StrKey.encodeMuxedContract(payload)
}

function invokeStellar(args: string[], label: string): string {
	console.log(`\n▶ ${label}`)
	const proc = Bun.spawnSync(["stellar", ...args], {
		stdout: "pipe",
		stderr: "pipe",
	})
	const stdout = new TextDecoder().decode(proc.stdout).trim()
	const stderr = new TextDecoder().decode(proc.stderr).trim()

	if (proc.exitCode !== 0) {
		console.error(`✖ Failed: ${label}`)
		if (stderr) console.error(stderr)
		if (stdout) console.error(stdout)
		process.exit(proc.exitCode ?? 1)
	}

	if (stdout) {
		console.log(`  ↳ ${stdout}`)
	}
	return stdout
}

function parseU64Output(output: string, label: string): bigint {
	const lines = output
		.split(/\r?\n/)
		.map((l) => l.trim().replace(/^"|"$/g, ""))
		.filter(Boolean)
	const last = lines[lines.length - 1]
	if (!last || !/^\d+$/.test(last)) {
		throw new Error(`Could not parse u64 from ${label} output: "${output}"`)
	}
	return BigInt(last)
}

function main() {
	const { adendaContractId, usdcContractId, network, accounts } = loadConfig()
	console.log("═══════════════════════════════════════════════════════════")
	console.log("  Adenda — AndesTech Portal Minero Testnet Seeder (CAP-84) ")
	console.log("═══════════════════════════════════════════════════════════")
	console.log(`  Network        : ${network}`)
	console.log(`  Adenda Contract: ${adendaContractId}`)
	console.log(`  USDC SAC       : ${usdcContractId}`)
	console.log(`  PM (Admin)     : ${accounts.pm}`)
	console.log(`  Cliente (Funder): ${accounts.cliente}`)

	// 1. Create project
	const pidOut = invokeStellar(
		[
			"contract",
			"invoke",
			"--id",
			adendaContractId,
			"--source-account",
			"pm",
			"--network",
			network,
			"--",
			"create_project",
			"--admin",
			accounts.pm,
			"--funder",
			accounts.cliente,
			"--token",
			usdcContractId,
		],
		"1. create_project(pm, cliente, usdc)",
	)
	const pid = parseU64Output(pidOut, "create_project")
	console.log(`  ✅ Project created with pid = ${pid.toString()}`)

	// 2. Add the 4 AndesTech nodes with future deadlines (+30d, +45d, +60d, +40d)
	const nowSec = Math.floor(Date.now() / 1000)
	const DAY = 86_400

	const nodes: Array<{
		id: number
		name: string
		payee: string
		amount: string
		deadline: number
		deps: string
	}> = [
		{
			id: 1,
			name: "Datos ($4,000)",
			payee: accounts.datos,
			amount: "40000000000",
			deadline: nowSec + 30 * DAY,
			deps: "[]",
		},
		{
			id: 2,
			name: "Diseño UI ($3,000)",
			payee: accounts.diseno,
			amount: "30000000000",
			deadline: nowSec + 45 * DAY,
			deps: "[1]",
		},
		{
			id: 3,
			name: "Auditoría ($3,000)",
			payee: accounts.auditoria,
			amount: "30000000000",
			deadline: nowSec + 60 * DAY,
			deps: "[2]",
		},
		{
			id: 4,
			name: "Redacción ($1,500)",
			payee: accounts.redaccion,
			amount: "15000000000",
			deadline: nowSec + 40 * DAY,
			deps: "[]",
		},
	]

	for (const node of nodes) {
		invokeStellar(
			[
				"contract",
				"invoke",
				"--id",
				adendaContractId,
				"--source-account",
				"pm",
				"--network",
				network,
				"--",
				"add_node",
				"--project_id",
				pid.toString(),
				"--payee",
				node.payee,
				"--amount",
				node.amount,
				"--deadline",
				node.deadline.toString(),
				"--dependencies",
				node.deps,
			],
			`2.${node.id}. add_node #${node.id} ${node.name} (deps=${node.deps})`,
		)
	}

	// 3. Derive Bell CAP-84 Genesis Muxed Address W(C_adenda, (pid << 32) | 0)
	const wGenesis = deriveMuxedContractAddress(adendaContractId, pid, 0n)
	const wAmendment1 = deriveMuxedContractAddress(adendaContractId, pid, 1n)
	console.log(`\n▶ 3. Derived Bell CAP-84 Muxed Addresses`)
	console.log(`  W(pid=${pid}, aid=0) Genesis : ${wGenesis}`)
	console.log(`  W(pid=${pid}, aid=1) Adenda 1: ${wAmendment1}`)

	// 4. Execute real Testnet SAC transfer from cliente to W(pid, 0) for $11,500 (115_000_000_000 stroops)
	invokeStellar(
		[
			"contract",
			"invoke",
			"--id",
			usdcContractId,
			"--source-account",
			"cliente",
			"--network",
			network,
			"--",
			"transfer",
			"--from",
			accounts.cliente,
			"--to",
			wGenesis,
			"--amount",
			"115000000000",
		],
		"4. SAC transfer $11,500 USDC from cliente → W(pid, 0) [Bell CAP-84 Push]",
	)

	// 5. Claim node deposits as pm for nodes 1..4
	for (const node of nodes) {
		invokeStellar(
			[
				"contract",
				"invoke",
				"--id",
				adendaContractId,
				"--source-account",
				"pm",
				"--network",
				network,
				"--",
				"claim_node_deposit",
				"--project_id",
				pid.toString(),
				"--node_id",
				node.id.toString(),
				"--amount",
				node.amount,
			],
			`5.${node.id}. claim_node_deposit #${node.id} (${node.amount} stroops)`,
		)
	}

	// 6. Approve nodes in DAG order 1, 2, 3, 4
	for (const node of nodes) {
		invokeStellar(
			[
				"contract",
				"invoke",
				"--id",
				adendaContractId,
				"--source-account",
				"pm",
				"--network",
				network,
				"--",
				"approve_node",
				"--project_id",
				pid.toString(),
				"--node_id",
				node.id.toString(),
			],
			`6.${node.id}. approve_node #${node.id} ${node.name}`,
		)
	}

	// 7. Summary output
	console.log("\n═══════════════════════════════════════════════════════════")
	console.log("  ✅ AndesTech Portal Minero seeded on Stellar Testnet!")
	console.log("═══════════════════════════════════════════════════════════")
	console.log(`  Project ID (pid)     : ${pid.toString()}`)
	console.log(`  W(pid, 0) Genesis    : ${wGenesis}`)
	console.log(`  W(pid, 1) Adenda v2  : ${wAmendment1}`)
	console.log(
		`  Dashboard URL        : http://localhost:5173/p/${pid.toString()}`,
	)
	console.log("═══════════════════════════════════════════════════════════\n")
}

main()
