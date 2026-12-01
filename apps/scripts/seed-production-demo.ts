#!/usr/bin/env bun
/**
 * Adenda — Production Demo Seeder on Stellar Testnet (CAP-84 Bell Architecture)
 *
 * Seeds 4 complete, realistic projects end-to-end on Stellar Testnet against the
 * hardened Adenda contract:
 *   1. AndesTech: "Portal Minero"             (100% Complete & Paid, v2 Adenda, permissionless payout)
 *   2. SolarGrid: "Parque Fotovoltaico Atacama" (Pending Adenda v2 — ready for interactive UI demo)
 *   3. BioLab:    "Plataforma Genómica"       (Risk Board — partial genesis funding 🟢/🟡/🔴)
 *   4. AgroChain: "Trazabilidad Café"         (Arbiter Cancellation — real payout + refund)
 *
 * Usage:
 *   bun run apps/scripts/seed-production-demo.ts
 */

import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { StrKey } from "../app-lib/sdk.ts"

const __dirname = dirname(fileURLToPath(import.meta.url))
const APPS_DIR = resolve(__dirname, "..")
const ENV_PATH = resolve(APPS_DIR, "app/.env")
const CONTRACT_JSON_PATH = resolve(APPS_DIR, "target/adenda.contract.json")

const STROOPS_PER_USDC = 10_000_000n
const DAY_SEC = 86_400

const ACCOUNT_ALIASES = [
	"pm",
	"cliente",
	"arbiter",
	"datos",
	"diseno",
	"auditoria",
	"redaccion",
	"pm2",
	"cliente2",
	"ing_solar",
	"biotech",
	"agro_dev",
] as const

type AccountAlias = (typeof ACCOUNT_ALIASES)[number]

interface InvokeResult {
	stdout: string
	stderr: string
	txHash: string | null
}

interface KeyTxRecord {
	project: string
	action: string
	txHash: string
}

interface ProjectSummary {
	pid: bigint
	name: string
	scenario: string
	wGenesis: string
	wAdenda1: string
	url: string
}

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

function resolveKeyAddress(alias: string): string {
	const proc = Bun.spawnSync(["stellar", "keys", "address", alias], {
		stdout: "pipe",
		stderr: "pipe",
	})
	if (proc.exitCode !== 0) {
		const err = new TextDecoder().decode(proc.stderr).trim()
		throw new Error(`Could not resolve stellar key "${alias}": ${err}`)
	}
	return new TextDecoder().decode(proc.stdout).trim()
}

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
		contractJson.contractId || "",
	)
	const usdcContractId = get(
		"PUBLIC_USDC_CONTRACT_ID",
		contractJson.usdcContractId || "",
	)
	const network = (
		get("PUBLIC_STELLAR_NETWORK", contractJson.network || "testnet")
	).toLowerCase()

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

	const accounts = {} as Record<AccountAlias, string>
	for (const alias of ACCOUNT_ALIASES) {
		const envKey = `PUBLIC_DEMO_${alias.toUpperCase()}`
		const addr = get(envKey) || resolveKeyAddress(alias)
		accounts[alias] = addr
	}

	return { adendaContractId, usdcContractId, network, accounts }
}

/**
 * Derives a CAP-84 Muxed Contract Address: W(C_adenda, (pid << 32) | aid)
 */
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

function usdc(amountUsd: number): string {
	const cents = BigInt(Math.round(amountUsd * 100))
	return (cents * (STROOPS_PER_USDC / 100n)).toString()
}

function formatUsdc(stroops: bigint): string {
	const sign = stroops < 0n ? "-" : ""
	const abs = stroops < 0n ? -stroops : stroops
	const whole = abs / STROOPS_PER_USDC
	const frac = (abs % STROOPS_PER_USDC)
		.toString()
		.padStart(7, "0")
		.slice(0, 2)
	const wholeFmt = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
	return `${sign}$${wholeFmt}.${frac}`
}

function explorerTxUrl(txHash: string, network: string): string {
	const net = network === "mainnet" ? "public" : "testnet"
	return `https://stellar.expert/explorer/${net}/tx/${txHash}`
}

function extractTxHash(stderr: string): string | null {
	const preferred = stderr.match(
		/(?:Signing transaction|transaction hash|tx hash)[^0-9a-f]*([0-9a-f]{64})/i,
	)
	if (preferred?.[1]) return preferred[1]
	const fallback = stderr.match(/\b([0-9a-f]{64})\b/i)
	return fallback?.[1] ?? null
}

function invokeStellar(
	args: string[],
	label: string,
	network: string,
	opts?: { silent?: boolean },
): InvokeResult {
	if (!opts?.silent) {
		console.log(`\n▶ ${label}`)
	}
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

	const txHash = extractTxHash(stderr)
	if (!opts?.silent) {
		if (stdout) {
			console.log(`  ↳ result : ${stdout}`)
		}
		if (txHash) {
			console.log(`  🔗 tx    : ${explorerTxUrl(txHash, network)}`)
		}
	}
	return { stdout, stderr, txHash }
}

function parseBigIntOutput(output: string, label: string): bigint {
	const lines = output
		.split(/\r?\n/)
		.map((l) => l.trim().replace(/^"|"$/g, ""))
		.filter(Boolean)
	const last = lines[lines.length - 1]
	if (!last || !/^-?\d+$/.test(last)) {
		throw new Error(`Could not parse integer from ${label} output: "${output}"`)
	}
	return BigInt(last)
}

function main() {
	const { adendaContractId, usdcContractId, network, accounts } = loadConfig()
	const nowSec = Math.floor(Date.now() / 1000)
	const keyTxs: KeyTxRecord[] = []
	const summaries: ProjectSummary[] = []

	const recordKeyTx = (project: string, action: string, res: InvokeResult) => {
		if (res.txHash) {
			keyTxs.push({ project, action, txHash: res.txHash })
		}
	}

	const invokeAdenda = (
		source: AccountAlias,
		fnArgs: string[],
		label: string,
	): InvokeResult =>
		invokeStellar(
			[
				"contract",
				"invoke",
				"--id",
				adendaContractId,
				"--source-account",
				source,
				"--network",
				network,
				"--",
				...fnArgs,
			],
			label,
			network,
		)

	const transferUsdc = (
		fromAlias: AccountAlias,
		toAddress: string,
		amountUsd: number,
		label: string,
	): InvokeResult =>
		invokeStellar(
			[
				"contract",
				"invoke",
				"--id",
				usdcContractId,
				"--source-account",
				fromAlias,
				"--network",
				network,
				"--",
				"transfer",
				"--from",
				accounts[fromAlias],
				"--to",
				toAddress,
				"--amount",
				usdc(amountUsd),
			],
			label,
			network,
		)

	const getUsdcBalance = (alias: AccountAlias): bigint => {
		const res = invokeStellar(
			[
				"contract",
				"invoke",
				"--id",
				usdcContractId,
				"--source-account",
				"pm",
				"--network",
				network,
				"--send",
				"no",
				"--",
				"balance",
				"--id",
				accounts[alias],
			],
			`balance(${alias})`,
			network,
			{ silent: true },
		)
		return parseBigIntOutput(res.stdout, `balance(${alias})`)
	}

	console.log("═══════════════════════════════════════════════════════════════════")
	console.log("  Adenda — Production Demo Seeder (4 Projects on Stellar Testnet) ")
	console.log("═══════════════════════════════════════════════════════════════════")
	console.log(`  Network         : ${network}`)
	console.log(`  Adenda Contract : ${adendaContractId}`)
	console.log(`  USDC SAC        : ${usdcContractId}`)
	console.log(`  Platform Admin  : pm (${accounts.pm})`)
	console.log(`  Arbiter         : arbiter (${accounts.arbiter})`)

	// =========================================================================
	// PROYECTO #1 — AndesTech: "Portal Minero" (100% Completo y Pagado)
	// =========================================================================
	console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
	console.log('  PROYECTO #1 — AndesTech: "Portal Minero" (End-to-End Pagado)')
	console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")

	const p1BeforeBalances = {
		datos: getUsdcBalance("datos"),
		diseno: getUsdcBalance("diseno"),
		auditoria: getUsdcBalance("auditoria"),
		redaccion: getUsdcBalance("redaccion"),
	}

	const p1Create = invokeAdenda(
		"pm",
		[
			"create_project",
			"--admin",
			accounts.pm,
			"--funder",
			accounts.cliente,
			"--arbiter",
			JSON.stringify(accounts.arbiter),
		],
		"P1.1 create_project(pm, cliente, arbiter)",
	)
	const pid1 = parseBigIntOutput(p1Create.stdout, "P1 create_project")
	recordKeyTx("P1 AndesTech", "create_project", p1Create)

	const p1Deadlines = {
		n1: nowSec + 30 * DAY_SEC,
		n2: nowSec + 45 * DAY_SEC,
		n3: nowSec + 60 * DAY_SEC,
		n4: nowSec + 40 * DAY_SEC,
	}

	const p1Nodes = [
		{ id: 1, name: "Datos", payee: accounts.datos, usd: 4000, deadline: p1Deadlines.n1, deps: "[]" },
		{ id: 2, name: "Diseño UI", payee: accounts.diseno, usd: 3000, deadline: p1Deadlines.n2, deps: "[1]" },
		{ id: 3, name: "Auditoría", payee: accounts.auditoria, usd: 3000, deadline: p1Deadlines.n3, deps: "[2]" },
		{ id: 4, name: "Redacción", payee: accounts.redaccion, usd: 1500, deadline: p1Deadlines.n4, deps: "[]" },
	]

	for (const n of p1Nodes) {
		invokeAdenda(
			"pm",
			[
				"add_node",
				"--project_id",
				pid1.toString(),
				"--payee",
				n.payee,
				"--amount",
				usdc(n.usd),
				"--deadline",
				n.deadline.toString(),
				"--dependencies",
				n.deps,
			],
			`P1.2.${n.id} add_node #${n.id} ${n.name} ($${n.usd}, deps=${n.deps})`,
		)
	}

	const p1W0 = deriveMuxedContractAddress(adendaContractId, pid1, 0n)
	const p1W1 = deriveMuxedContractAddress(adendaContractId, pid1, 1n)
	console.log(`\n  W(${pid1}, 0) Genesis : ${p1W0}`)
	console.log(`  W(${pid1}, 1) Adenda 1: ${p1W1}`)

	const p1Push0 = transferUsdc(
		"cliente",
		p1W0,
		11_500,
		`P1.3 Bell CAP-84 Push: cliente → W(${pid1}, 0) [$11,500 USDC]`,
	)
	recordKeyTx("P1 AndesTech", "Bell Push Genesis ($11,500)", p1Push0)

	for (const n of p1Nodes) {
		invokeAdenda(
			"pm",
			[
				"claim_node_deposit",
				"--project_id",
				pid1.toString(),
				"--node_id",
				n.id.toString(),
				"--amount",
				usdc(n.usd),
			],
			`P1.4.${n.id} claim_node_deposit #${n.id} ($${n.usd}) [auth: pm]`,
		)
	}

	for (const n of p1Nodes) {
		invokeAdenda(
			"cliente",
			[
				"approve_node",
				"--project_id",
				pid1.toString(),
				"--node_id",
				n.id.toString(),
				"--approver",
				accounts.cliente,
			],
			`P1.5.${n.id} approve_node #${n.id} ${n.name} [approver: cliente]`,
		)
	}

	const p1Changes = JSON.stringify([
		{
			target: 1,
			payee: null,
			amount: usdc(5000),
			deadline: p1Deadlines.n1 + 14 * DAY_SEC,
			dependencies: null,
		},
		{
			target: 2,
			payee: null,
			amount: usdc(3600),
			deadline: p1Deadlines.n2 + 14 * DAY_SEC,
			dependencies: null,
		},
		{
			target: 3,
			payee: null,
			amount: usdc(3400),
			deadline: p1Deadlines.n3 + 14 * DAY_SEC,
			dependencies: null,
		},
	])

	const p1Amend = invokeAdenda(
		"pm",
		[
			"create_amendment",
			"--project_id",
			pid1.toString(),
			"--changes",
			p1Changes,
		],
		"P1.6 create_amendment #1 (+$1,000 #1, +$600 #2, +$400 #3, +14d = +$2,000)",
	)
	const p1Aid = parseBigIntOutput(p1Amend.stdout, "P1 create_amendment")
	recordKeyTx("P1 AndesTech", "create_amendment #1 (+$2,000)", p1Amend)

	const p1Signers: AccountAlias[] = ["datos", "diseno", "auditoria", "cliente"]
	for (let i = 0; i < p1Signers.length; i++) {
		const signer = p1Signers[i]
		invokeAdenda(
			signer,
			[
				"sign_amendment",
				"--project_id",
				pid1.toString(),
				"--amendment_id",
				p1Aid.toString(),
				"--signer",
				accounts[signer],
			],
			`P1.7.${i + 1} sign_amendment #${p1Aid} by ${signer} (${i + 1}/4 — still v1 until funded)`,
		)
	}

	const p1Push1 = transferUsdc(
		"cliente",
		p1W1,
		2_000,
		`P1.8 Bell CAP-84 Push: cliente → W(${pid1}, ${p1Aid}) [$2,000 USDC]`,
	)
	recordKeyTx("P1 AndesTech", "Bell Push Adenda #1 ($2,000)", p1Push1)

	const p1ClaimPush = invokeAdenda(
		"pm",
		[
			"claim_push_deposit",
			"--project_id",
			pid1.toString(),
			"--amendment_id",
			p1Aid.toString(),
			"--amount",
			usdc(2_000),
		],
		`P1.9 claim_push_deposit #${p1Aid} ($2,000) → activates v2 atomically!`,
	)
	recordKeyTx("P1 AndesTech", "claim_push_deposit → v2 Activated", p1ClaimPush)

	for (const nodeId of [1, 2, 3]) {
		invokeAdenda(
			"cliente",
			[
				"approve_node",
				"--project_id",
				pid1.toString(),
				"--node_id",
				nodeId.toString(),
				"--approver",
				accounts.cliente,
			],
			`P1.10.${nodeId} re-approve node #${nodeId} after v2 activation [approver: cliente]`,
		)
	}

	// Permissionless payout: invoked by `datos` (a provider, NOT the PM!)
	const p1Release = invokeAdenda(
		"datos",
		[
			"release_batch",
			"--project_id",
			pid1.toString(),
			"--node_ids",
			"[1,2,3,4]",
		],
		"P1.11 release_batch([1, 2, 3, 4]) by datos [PERMISSIONLESS PAYOUT!]",
	)
	recordKeyTx("P1 AndesTech", "release_batch (by datos, permissionless)", p1Release)

	const p1AfterBalances = {
		datos: getUsdcBalance("datos"),
		diseno: getUsdcBalance("diseno"),
		auditoria: getUsdcBalance("auditoria"),
		redaccion: getUsdcBalance("redaccion"),
	}

	console.log("\n  💰 Proyecto #1 — Final Provider USDC Balances (and payout delta):")
	console.log(
		`     datos     : ${formatUsdc(p1AfterBalances.datos)}  (Δ ${formatUsdc(p1AfterBalances.datos - p1BeforeBalances.datos)}, expected +$5,000.00)`,
	)
	console.log(
		`     diseno    : ${formatUsdc(p1AfterBalances.diseno)}  (Δ ${formatUsdc(p1AfterBalances.diseno - p1BeforeBalances.diseno)}, expected +$3,600.00)`,
	)
	console.log(
		`     auditoria : ${formatUsdc(p1AfterBalances.auditoria)}  (Δ ${formatUsdc(p1AfterBalances.auditoria - p1BeforeBalances.auditoria)}, expected +$3,400.00)`,
	)
	console.log(
		`     redaccion : ${formatUsdc(p1AfterBalances.redaccion)}  (Δ ${formatUsdc(p1AfterBalances.redaccion - p1BeforeBalances.redaccion)}, expected +$1,500.00)`,
	)

	summaries.push({
		pid: pid1,
		name: 'AndesTech: "Portal Minero"',
		scenario: "v2 Released (100% Paid, $13,500)",
		wGenesis: p1W0,
		wAdenda1: p1W1,
		url: `http://localhost:5173/p/${pid1.toString()}`,
	})

	// =========================================================================
	// PROYECTO #2 — SolarGrid: "Parque Fotovoltaico Atacama" (Adenda v2 Pendiente)
	// =========================================================================
	console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
	console.log('  PROYECTO #2 — SolarGrid: "Parque Fotovoltaico Atacama" (UI Demo)')
	console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")

	const p2Create = invokeAdenda(
		"pm2",
		[
			"create_project",
			"--admin",
			accounts.pm2,
			"--funder",
			accounts.cliente2,
			"--arbiter",
			JSON.stringify(accounts.arbiter),
		],
		"P2.1 create_project(pm2, cliente2, arbiter)",
	)
	const pid2 = parseBigIntOutput(p2Create.stdout, "P2 create_project")
	recordKeyTx("P2 SolarGrid", "create_project", p2Create)

	const p2Deadlines = {
		n1: nowSec + 30 * DAY_SEC,
		n2: nowSec + 50 * DAY_SEC,
		n3: nowSec + 70 * DAY_SEC,
	}

	const p2Nodes = [
		{ id: 1, name: "Ingeniería", payee: accounts.ing_solar, usd: 5000, deadline: p2Deadlines.n1, deps: "[]" },
		{ id: 2, name: "Inversores", payee: accounts.datos, usd: 4000, deadline: p2Deadlines.n2, deps: "[1]" },
		{ id: 3, name: "Certificación", payee: accounts.auditoria, usd: 2000, deadline: p2Deadlines.n3, deps: "[2]" },
	]

	for (const n of p2Nodes) {
		invokeAdenda(
			"pm2",
			[
				"add_node",
				"--project_id",
				pid2.toString(),
				"--payee",
				n.payee,
				"--amount",
				usdc(n.usd),
				"--deadline",
				n.deadline.toString(),
				"--dependencies",
				n.deps,
			],
			`P2.2.${n.id} add_node #${n.id} ${n.name} ($${n.usd}, deps=${n.deps})`,
		)
	}

	const p2W0 = deriveMuxedContractAddress(adendaContractId, pid2, 0n)
	const p2W1 = deriveMuxedContractAddress(adendaContractId, pid2, 1n)
	console.log(`\n  W(${pid2}, 0) Genesis : ${p2W0}`)
	console.log(`  W(${pid2}, 1) Adenda 1: ${p2W1}`)

	const p2Push0 = transferUsdc(
		"cliente2",
		p2W0,
		11_000,
		`P2.3 Bell CAP-84 Push: cliente2 → W(${pid2}, 0) [$11,000 USDC]`,
	)
	recordKeyTx("P2 SolarGrid", "Bell Push Genesis ($11,000)", p2Push0)

	for (const n of p2Nodes) {
		invokeAdenda(
			"pm",
			[
				"claim_node_deposit",
				"--project_id",
				pid2.toString(),
				"--node_id",
				n.id.toString(),
				"--amount",
				usdc(n.usd),
			],
			`P2.4.${n.id} claim_node_deposit #${n.id} ($${n.usd}) [auth: pm]`,
		)
	}

	for (const n of p2Nodes) {
		invokeAdenda(
			"cliente2",
			[
				"approve_node",
				"--project_id",
				pid2.toString(),
				"--node_id",
				n.id.toString(),
				"--approver",
				accounts.cliente2,
			],
			`P2.5.${n.id} approve_node #${n.id} ${n.name} [approver: cliente2]`,
		)
	}

	const p2Changes = JSON.stringify([
		{
			target: 1,
			payee: null,
			amount: usdc(6500),
			deadline: p2Deadlines.n1 + 10 * DAY_SEC,
			dependencies: null,
		},
		{
			target: 2,
			payee: null,
			amount: usdc(5000),
			deadline: p2Deadlines.n2 + 10 * DAY_SEC,
			dependencies: null,
		},
	])

	const p2Amend = invokeAdenda(
		"pm2",
		[
			"create_amendment",
			"--project_id",
			pid2.toString(),
			"--changes",
			p2Changes,
		],
		"P2.6 create_amendment #1 (+$1,500 #1, +$1,000 #2, +10d = +$2,500; #3 cascades!)",
	)
	const p2Aid = parseBigIntOutput(p2Amend.stdout, "P2 create_amendment")
	recordKeyTx("P2 SolarGrid", "create_amendment #1 (+$2,500)", p2Amend)

	// 3/4 sign — leave cliente2 unsigned for live UI demo!
	const p2Signers: AccountAlias[] = ["ing_solar", "datos", "auditoria"]
	for (let i = 0; i < p2Signers.length; i++) {
		const signer = p2Signers[i]
		invokeAdenda(
			signer,
			[
				"sign_amendment",
				"--project_id",
				pid2.toString(),
				"--amendment_id",
				p2Aid.toString(),
				"--signer",
				accounts[signer],
			],
			`P2.7.${i + 1} sign_amendment #${p2Aid} by ${signer} (${i + 1}/4 — cliente2 left for UI demo)`,
		)
	}

	const p2Push1 = transferUsdc(
		"cliente2",
		p2W1,
		2_500,
		`P2.8 Bell CAP-84 Push: cliente2 → W(${pid2}, ${p2Aid}) [$2,500 USDC]`,
	)
	recordKeyTx("P2 SolarGrid", "Bell Push Adenda #1 ($2,500)", p2Push1)

	const p2ClaimPartial = invokeAdenda(
		"pm",
		[
			"claim_push_deposit",
			"--project_id",
			pid2.toString(),
			"--amendment_id",
			p2Aid.toString(),
			"--amount",
			usdc(1_000),
		],
		`P2.9 claim_push_deposit #${p2Aid} partial ($1,000 claimed; $1,500 unallocated in vault for UI!)`,
	)
	recordKeyTx("P2 SolarGrid", "claim_push_deposit partial ($1,000 / $2,500)", p2ClaimPartial)

	summaries.push({
		pid: pid2,
		name: 'SolarGrid: "Parque Fotovoltaico Atacama"',
		scenario: "Adenda v2 Pending (3/4 signed, $1,500 ready to claim)",
		wGenesis: p2W0,
		wAdenda1: p2W1,
		url: `http://localhost:5173/p/${pid2.toString()}`,
	})

	// =========================================================================
	// PROYECTO #3 — BioLab: "Plataforma Genómica" (Tablero de Riesgo)
	// =========================================================================
	console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
	console.log('  PROYECTO #3 — BioLab: "Plataforma Genómica" (Risk Board 🟢/🟡/🔴)')
	console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")

	const p3Create = invokeAdenda(
		"pm",
		[
			"create_project",
			"--admin",
			accounts.pm,
			"--funder",
			accounts.cliente,
			"--arbiter",
			JSON.stringify(accounts.arbiter),
		],
		"P3.1 create_project(pm, cliente, arbiter)",
	)
	const pid3 = parseBigIntOutput(p3Create.stdout, "P3 create_project")
	recordKeyTx("P3 BioLab", "create_project", p3Create)

	const p3Nodes = [
		{ id: 1, name: "Secuenciación", payee: accounts.biotech, usd: 6000, deadline: nowSec + 25 * DAY_SEC, deps: "[]" },
		{ id: 2, name: "Pipeline IA", payee: accounts.datos, usd: 4000, deadline: nowSec + 45 * DAY_SEC, deps: "[1]" },
		{ id: 3, name: "Validación", payee: accounts.auditoria, usd: 3000, deadline: nowSec + 65 * DAY_SEC, deps: "[2]" },
	]

	for (const n of p3Nodes) {
		invokeAdenda(
			"pm",
			[
				"add_node",
				"--project_id",
				pid3.toString(),
				"--payee",
				n.payee,
				"--amount",
				usdc(n.usd),
				"--deadline",
				n.deadline.toString(),
				"--dependencies",
				n.deps,
			],
			`P3.2.${n.id} add_node #${n.id} ${n.name} ($${n.usd}, deps=${n.deps})`,
		)
	}

	const p3W0 = deriveMuxedContractAddress(adendaContractId, pid3, 0n)
	const p3W1 = deriveMuxedContractAddress(adendaContractId, pid3, 1n)
	console.log(`\n  W(${pid3}, 0) Genesis : ${p3W0}`)
	console.log(`  W(${pid3}, 1) Adenda 1: ${p3W1}`)

	const p3Push0 = transferUsdc(
		"cliente",
		p3W0,
		7_500,
		`P3.3 Bell CAP-84 Push partial: cliente → W(${pid3}, 0) [$7,500 / $13,000 USDC]`,
	)
	recordKeyTx("P3 BioLab", "Bell Push Partial Genesis ($7,500)", p3Push0)

	invokeAdenda(
		"pm",
		[
			"claim_node_deposit",
			"--project_id",
			pid3.toString(),
			"--node_id",
			"1",
			"--amount",
			usdc(6_000),
		],
		"P3.4.1 claim_node_deposit #1 full ($6,000 → 🟢 Funded)",
	)

	const p3Claim2 = invokeAdenda(
		"pm",
		[
			"claim_node_deposit",
			"--project_id",
			pid3.toString(),
			"--node_id",
			"2",
			"--amount",
			usdc(1_500),
		],
		"P3.4.2 claim_node_deposit #2 partial ($1,500 / $4,000 → 🟡 Draft Partial; #3 🔴 $0)",
	)
	recordKeyTx("P3 BioLab", "claim_node_deposit #2 partial ($1,500)", p3Claim2)

	summaries.push({
		pid: pid3,
		name: 'BioLab: "Plataforma Genómica"',
		scenario: "Risk Board (🟢 $6k / 🟡 $1.5k/$4k / 🔴 $0/$3k)",
		wGenesis: p3W0,
		wAdenda1: p3W1,
		url: `http://localhost:5173/p/${pid3.toString()}`,
	})

	// =========================================================================
	// PROYECTO #4 — AgroChain: "Trazabilidad Café" (Cancelación por Árbitro)
	// =========================================================================
	console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
	console.log('  PROYECTO #4 — AgroChain: "Trazabilidad Café" (Arbiter Cancel)')
	console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")

	const p4AgroBefore = getUsdcBalance("agro_dev")
	const p4Cliente2Before = getUsdcBalance("cliente2")

	const p4Create = invokeAdenda(
		"pm2",
		[
			"create_project",
			"--admin",
			accounts.pm2,
			"--funder",
			accounts.cliente2,
			"--arbiter",
			JSON.stringify(accounts.arbiter),
		],
		"P4.1 create_project(pm2, cliente2, arbiter)",
	)
	const pid4 = parseBigIntOutput(p4Create.stdout, "P4 create_project")
	recordKeyTx("P4 AgroChain", "create_project", p4Create)

	const p4Nodes = [
		{ id: 1, name: "Sensores IoT", payee: accounts.agro_dev, usd: 3000, deadline: nowSec + 20 * DAY_SEC, deps: "[]" },
		{ id: 2, name: "Backend", payee: accounts.datos, usd: 2500, deadline: nowSec + 35 * DAY_SEC, deps: "[1]" },
		{ id: 3, name: "App Móvil", payee: accounts.diseno, usd: 2000, deadline: nowSec + 50 * DAY_SEC, deps: "[2]" },
	]

	for (const n of p4Nodes) {
		invokeAdenda(
			"pm2",
			[
				"add_node",
				"--project_id",
				pid4.toString(),
				"--payee",
				n.payee,
				"--amount",
				usdc(n.usd),
				"--deadline",
				n.deadline.toString(),
				"--dependencies",
				n.deps,
			],
			`P4.2.${n.id} add_node #${n.id} ${n.name} ($${n.usd}, deps=${n.deps})`,
		)
	}

	const p4W0 = deriveMuxedContractAddress(adendaContractId, pid4, 0n)
	const p4W1 = deriveMuxedContractAddress(adendaContractId, pid4, 1n)
	console.log(`\n  W(${pid4}, 0) Genesis : ${p4W0}`)
	console.log(`  W(${pid4}, 1) Adenda 1: ${p4W1}`)

	const p4Push0 = transferUsdc(
		"cliente2",
		p4W0,
		7_500,
		`P4.3 Bell CAP-84 Push: cliente2 → W(${pid4}, 0) [$7,500 USDC]`,
	)
	recordKeyTx("P4 AgroChain", "Bell Push Genesis ($7,500)", p4Push0)

	for (const n of p4Nodes) {
		invokeAdenda(
			"pm",
			[
				"claim_node_deposit",
				"--project_id",
				pid4.toString(),
				"--node_id",
				n.id.toString(),
				"--amount",
				usdc(n.usd),
			],
			`P4.4.${n.id} claim_node_deposit #${n.id} ($${n.usd}) [auth: pm]`,
		)
	}

	// Approve ONLY #1
	invokeAdenda(
		"cliente2",
		[
			"approve_node",
			"--project_id",
			pid4.toString(),
			"--node_id",
			"1",
			"--approver",
			accounts.cliente2,
		],
		"P4.5 approve_node #1 Sensores IoT ONLY [approver: cliente2]",
	)

	// Arbiter cancels project → pays #1 ($3,000 to agro_dev), cancels #2/#3, refunds $4,500 to cliente2
	const p4Cancel = invokeAdenda(
		"arbiter",
		[
			"cancel_project",
			"--project_id",
			pid4.toString(),
			"--by_arbiter",
		],
		"P4.6 cancel_project(by_arbiter=true) [auth: arbiter → $3,000 paid + $4,500 refunded!]",
	)
	const refundedStroops = parseBigIntOutput(p4Cancel.stdout, "P4 cancel_project")
	recordKeyTx("P4 AgroChain", "cancel_project (by_arbiter=true)", p4Cancel)

	const p4AgroAfter = getUsdcBalance("agro_dev")
	const p4Cliente2After = getUsdcBalance("cliente2")

	console.log("\n  ⚖️  Proyecto #4 — Arbiter Settlement Summary:")
	console.log(
		`     agro_dev  : ${formatUsdc(p4AgroAfter)} (Δ ${formatUsdc(p4AgroAfter - p4AgroBefore)}, expected +$3,000.00)`,
	)
	console.log(
		`     cliente2  : ${formatUsdc(p4Cliente2After)} (net Δ ${formatUsdc(p4Cliente2After - p4Cliente2Before)}, refunded ${formatUsdc(refundedStroops)})`,
	)

	summaries.push({
		pid: pid4,
		name: 'AgroChain: "Trazabilidad Café"',
		scenario: "Cancelled by Arbiter ($3k Paid + $4.5k Refunded)",
		wGenesis: p4W0,
		wAdenda1: p4W1,
		url: `http://localhost:5173/p/${pid4.toString()}`,
	})

	// =========================================================================
	// FINAL SUMMARY TABLE
	// =========================================================================
	console.log("\n═══════════════════════════════════════════════════════════════════")
	console.log("  ✅ ALL 4 PRODUCTION DEMO PROJECTS SEEDED ON STELLAR TESTNET!")
	console.log("═══════════════════════════════════════════════════════════════════\n")

	console.log(
		"  PID | Project                                 | Scenario",
	)
	console.log(
		"  ----+-----------------------------------------+-------------------------------------------------",
	)
	for (const s of summaries) {
		const pidCol = `#${s.pid.toString()}`.padEnd(3)
		const nameCol = s.name.padEnd(39)
		console.log(`  ${pidCol} | ${nameCol} | ${s.scenario}`)
	}

	console.log("\n  CAP-84 Bell Addresses & Dashboard Links:")
	for (const s of summaries) {
		console.log(`\n  ▸ Project #${s.pid.toString()} — ${s.name}`)
		console.log(`    Dashboard : ${s.url}`)
		console.log(`    W(${s.pid}, 0)   : ${s.wGenesis}`)
		console.log(`    W(${s.pid}, 1)   : ${s.wAdenda1}`)
	}

	console.log("\n  Key Stellar Expert Transaction Links:")
	for (const tx of keyTxs) {
		console.log(
			`    [${tx.project.padEnd(12)}] ${tx.action.padEnd(42)} → ${explorerTxUrl(tx.txHash, network)}`,
		)
	}
	console.log("")
}

main()
