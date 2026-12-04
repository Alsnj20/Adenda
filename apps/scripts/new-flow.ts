#!/usr/bin/env bun

import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { stdin as input, stdout as output } from "node:process"
import { createInterface } from "node:readline/promises"
import { fileURLToPath } from "node:url"
import { sha256Hex } from "../api/src/hash.ts"
import { StrKey } from "../app-lib/sdk.ts"

const __dirname = dirname(fileURLToPath(import.meta.url))
const APPS_DIR = resolve(__dirname, "..")
const ENV_PATH = resolve(APPS_DIR, "app/.env")
const CONTRACT_JSON_PATH = resolve(APPS_DIR, "target/adenda.contract.json")

const STROOPS_PER_USDC = 10_000_000n
const DAY_SEC = 86_400

const DEFAULT_PROVIDER_POOL = [
	"datos",
	"diseno",
	"auditoria",
	"redaccion",
	"ing_solar",
	"biotech",
	"agro_dev",
] as const

interface NodeSpec {
	index: number
	title: string
	amountUsd: number
	amountStroops: bigint
	deps: number[]
}

type PayoutMode = "ByDeliverable" | "AllOrNothing"

interface CliOptions {
	name?: string
	nodesRaw?: string
	fundUsd?: number
	mode: PayoutMode
	newUsers: boolean
	newUsersExplicit: boolean
	help: boolean
}

interface InvokeResult {
	stdout: string
	stderr: string
	txHash: string | null
}

interface TxRecord {
	label: string
	txHash: string
}

function printHelp() {
	console.log(`
Adenda — Custom Project Flow CLI (Stellar Testnet)

Usage:
  bun run apps/scripts/new-flow.ts [options]

Options:
  --name <string>        Project title (e.g. "Mi Proyecto")
  --nodes <spec>         Nodes in format "Title:AmountUSDC[:DepIndex]"
                         Example: "Backend:2000,Frontend:1500:1,QA:1000:2"
                         Multiple deps: "QA:1000:1+2"
  --fund <amountUSDC>    Optional USDC to push via Bell W(pid, 0) & claim
  --mode <mode>          Payout mode: ByDeliverable (default) or AllOrNothing
  --new-users            Generate brand-new Testnet accounts, add USDC:pm
                         trustlines, and mint test USDC to the new client
  -h, --help             Show this help message

If --name or --nodes are omitted, interactive prompts will guide you.
`)
}

function parsePayoutMode(raw: string): PayoutMode {
	if (raw === "ByDeliverable" || raw === "AllOrNothing") return raw
	throw new Error(
		`Invalid --mode value: "${raw}". Expected ByDeliverable or AllOrNothing`,
	)
}

function parseArgs(argv: string[]): CliOptions {
	const opts: CliOptions = {
		mode: "ByDeliverable",
		newUsers: false,
		newUsersExplicit: false,
		help: false,
	}

	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i]
		if (arg === "-h" || arg === "--help") {
			opts.help = true
		} else if (arg === "--new-users") {
			opts.newUsers = true
			opts.newUsersExplicit = true
		} else if (arg === "--name" && argv[i + 1]) {
			opts.name = argv[++i]
		} else if (arg.startsWith("--name=")) {
			opts.name = arg.slice("--name=".length)
		} else if (arg === "--nodes" && argv[i + 1]) {
			opts.nodesRaw = argv[++i]
		} else if (arg.startsWith("--nodes=")) {
			opts.nodesRaw = arg.slice("--nodes=".length)
		} else if (arg === "--mode" && argv[i + 1]) {
			opts.mode = parsePayoutMode(argv[++i])
		} else if (arg.startsWith("--mode=")) {
			opts.mode = parsePayoutMode(arg.slice("--mode=".length))
		} else if (arg === "--fund" && argv[i + 1]) {
			const parsed = Number(argv[++i])
			if (!Number.isFinite(parsed) || parsed < 0) {
				throw new Error(`Invalid --fund amount: "${argv[i]}"`)
			}
			opts.fundUsd = parsed
		} else if (arg.startsWith("--fund=")) {
			const raw = arg.slice("--fund=".length)
			const parsed = Number(raw)
			if (!Number.isFinite(parsed) || parsed < 0) {
				throw new Error(`Invalid --fund amount: "${raw}"`)
			}
			opts.fundUsd = parsed
		} else {
			throw new Error(`Unknown argument: ${arg} (use --help for usage)`)
		}
	}

	return opts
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
	const network = get(
		"PUBLIC_STELLAR_NETWORK",
		contractJson.network || "testnet",
	).toLowerCase()
	const apiUrl = get("PUBLIC_API_URL", "http://localhost:3001").replace(
		/\/+$/,
		"",
	)

	if (!adendaContractId || !usdcContractId) {
		throw new Error(
			`Missing PUBLIC_ADENDA_CONTRACT_ID or PUBLIC_USDC_CONTRACT_ID in ${ENV_PATH} / ${CONTRACT_JSON_PATH}`,
		)
	}

	const getAccount = (alias: string): string =>
		get(`PUBLIC_DEMO_${alias.toUpperCase()}`) || resolveKeyAddress(alias)

	return {
		adendaContractId,
		usdcContractId,
		network,
		apiUrl,
		getAccount,
	}
}

function usdcToStroops(amountUsd: number): bigint {
	const cents = BigInt(Math.round(amountUsd * 100))
	return cents * (STROOPS_PER_USDC / 100n)
}

function formatUsdc(stroops: bigint): string {
	const sign = stroops < 0n ? "-" : ""
	const abs = stroops < 0n ? -stroops : stroops
	const whole = abs / STROOPS_PER_USDC
	const frac = (abs % STROOPS_PER_USDC).toString().padStart(7, "0").slice(0, 2)
	const wholeFmt = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
	return `${sign}$${wholeFmt}.${frac}`
}

function encodeMuxId(pid: bigint, aid: bigint): bigint {
	return (pid << 32n) | (aid & 0xffffffffn)
}

function deriveMuxedContractAddress(
	contractId: string,
	pid: bigint,
	aid: bigint,
): string {
	const muxId = encodeMuxId(pid, aid)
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

function runStellar(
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
		if (stdout) console.log(`  ↳ result : ${stdout}`)
		if (txHash) console.log(`  🔗 tx    : ${explorerTxUrl(txHash, network)}`)
	}
	return { stdout, stderr, txHash }
}

function parseBigIntOutput(outputStr: string, label: string): bigint {
	const lines = outputStr
		.split(/\r?\n/)
		.map((l) => l.trim().replace(/^"|"$/g, ""))
		.filter(Boolean)
	const last = lines[lines.length - 1]
	if (!last || !/^-?\d+$/.test(last)) {
		throw new Error(`Could not parse integer from ${label}: "${outputStr}"`)
	}
	return BigInt(last)
}

function parseNodesSpec(raw: string): NodeSpec[] {
	const parts = raw
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean)

	if (parts.length === 0) {
		throw new Error("At least one node must be specified.")
	}

	return parts.map((part, idx) => {
		const segments = part.split(":").map((s) => s.trim())
		if (segments.length < 2 || segments.length > 3) {
			throw new Error(
				`Invalid node spec "${part}". Expected format Title:AmountUSDC[:DepIndex]`,
			)
		}
		const title = segments[0]
		const amountUsd = Number(segments[1])
		if (!title) {
			throw new Error(`Missing node title in "${part}"`)
		}
		if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
			throw new Error(`Invalid USDC amount in "${part}"`)
		}

		const deps: number[] = []
		if (segments[2]) {
			for (const depToken of segments[2].split("+")) {
				const depId = Number(depToken.trim())
				if (!Number.isInteger(depId) || depId < 1 || depId >= idx + 1) {
					throw new Error(
						`Invalid dependency "${depToken}" on node #${idx + 1} (${title}). Dependencies must reference earlier nodes (1..${idx}).`,
					)
				}
				if (!deps.includes(depId)) deps.push(depId)
			}
		}

		return {
			index: idx + 1,
			title,
			amountUsd,
			amountStroops: usdcToStroops(amountUsd),
			deps,
		}
	})
}

async function promptMissingOptions(opts: CliOptions): Promise<{
	name: string
	nodes: NodeSpec[]
	fundUsd: number | undefined
	newUsers: boolean
}> {
	const needsInteractive = !opts.name || !opts.nodesRaw
	if (!needsInteractive) {
		const { name, nodesRaw } = opts
		if (name == null || nodesRaw == null) throw new Error("Missing options")
		return {
			name,
			nodes: parseNodesSpec(nodesRaw),
			fundUsd: opts.fundUsd,
			newUsers: opts.newUsers,
		}
	}

	const rl = createInterface({ input, output })
	try {
		console.log("═══════════════════════════════════════════════════════════")
		console.log("  Adenda — Interactive New Project Flow Setup (Testnet)    ")
		console.log("═══════════════════════════════════════════════════════════\n")

		let name = opts.name
		if (!name) {
			const ans = (await rl.question("Project name [Mi Proyecto]: ")).trim()
			name = ans || "Mi Proyecto"
		}

		let nodesRaw = opts.nodesRaw
		if (!nodesRaw) {
			const ans = (
				await rl.question(
					"Nodes (Title:AmountUSDC[:DepIdx]) [Backend:2000,Frontend:1500:1,QA:1000:2]: ",
				)
			).trim()
			nodesRaw = ans || "Backend:2000,Frontend:1500:1,QA:1000:2"
		}
		const nodes = parseNodesSpec(nodesRaw)
		const totalUsd = nodes.reduce((acc, n) => acc + n.amountUsd, 0)

		let fundUsd = opts.fundUsd
		if (fundUsd === undefined) {
			const ans = (
				await rl.question(
					`Initial Bell CAP-84 funding in USDC (0 to skip, total budget $${totalUsd}) [${totalUsd}]: `,
				)
			).trim()
			if (ans === "") {
				fundUsd = totalUsd
			} else {
				const parsed = Number(ans)
				if (!Number.isFinite(parsed) || parsed < 0) {
					throw new Error(`Invalid funding amount: "${ans}"`)
				}
				fundUsd = parsed > 0 ? parsed : undefined
			}
		}

		let newUsers = opts.newUsers
		if (!opts.newUsersExplicit) {
			const ans = (
				await rl.question(
					"Generate brand-new Testnet accounts + USDC trustlines + mint? (y/N): ",
				)
			)
				.trim()
				.toLowerCase()
			newUsers = ans === "y" || ans === "yes"
		}

		return { name, nodes, fundUsd, newUsers }
	} finally {
		rl.close()
	}
}

async function syncToApi(
	apiUrl: string,
	method: "PUT" | "POST",
	path: string,
	body: unknown,
) {
	try {
		await fetch(`${apiUrl}${path}`, {
			method,
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		})
	} catch {
		return
	}
}

async function main() {
	const rawOpts = parseArgs(process.argv.slice(2))
	if (rawOpts.help) {
		printHelp()
		return
	}

	const { adendaContractId, usdcContractId, network, apiUrl, getAccount } =
		loadConfig()
	const { name, nodes, fundUsd, newUsers } = await promptMissingOptions(rawOpts)

	const pmAddr = getAccount("pm")
	const arbiterAddr = getAccount("arbiter")
	const totalBudgetUsd = nodes.reduce((acc, n) => acc + n.amountUsd, 0)
	const txLinks: TxRecord[] = []

	const recordTx = (label: string, res: InvokeResult) => {
		if (res.txHash) txLinks.push({ label, txHash: res.txHash })
	}

	console.log(
		"\n═══════════════════════════════════════════════════════════════════",
	)
	console.log(`  Adenda — New Project Flow: "${name}"`)
	console.log(
		"═══════════════════════════════════════════════════════════════════",
	)
	console.log(`  Network         : ${network}`)
	console.log(`  Adenda Contract : ${adendaContractId}`)
	console.log(`  USDC SAC        : ${usdcContractId}`)
	console.log(`  Payout Mode     : ${rawOpts.mode}`)
	console.log(
		`  Nodes           : ${nodes.length} (Total Budget: $${totalBudgetUsd.toLocaleString("en-US")})`,
	)
	console.log(
		`  Initial Fund    : ${fundUsd ? `$${fundUsd.toLocaleString("en-US")} USDC` : "None (Draft only)"}`,
	)
	console.log(
		`  New Accounts    : ${newUsers ? "Yes (auto-generate + Friendbot + trustlines + mint)" : "No (reusing Testnet demo identities)"}`,
	)

	let clientAlias = "cliente"
	let clientAddr = getAccount("cliente")
	const providerAssignments: Array<{ alias: string; address: string }> = []

	if (newUsers) {
		const tag = Date.now().toString(36).slice(-5)
		clientAlias = `flow_cli_${tag}`
		console.log(`\n▶ Provisioning brand-new Testnet accounts (tag=${tag})...`)

		runStellar(
			["keys", "generate", clientAlias, "--network", network, "--fund"],
			`Generate & Friendbot-fund client "${clientAlias}"`,
			network,
		)
		clientAddr = resolveKeyAddress(clientAlias)

		const cliTrust = runStellar(
			[
				"tx",
				"new",
				"change-trust",
				"--source-account",
				clientAlias,
				"--line",
				`USDC:${pmAddr}`,
				"--network",
				network,
			],
			`Add USDC:pm trustline for "${clientAlias}"`,
			network,
		)
		recordTx(`Trustline (${clientAlias})`, cliTrust)

		const mintUsd = Math.max(totalBudgetUsd * 2, fundUsd ?? 0, 25_000)
		const mintRes = runStellar(
			[
				"contract",
				"invoke",
				"--id",
				usdcContractId,
				"--source-account",
				"pm",
				"--network",
				network,
				"--",
				"mint",
				"--to",
				clientAddr,
				"--amount",
				usdcToStroops(mintUsd).toString(),
			],
			`Mint $${mintUsd.toLocaleString("en-US")} test USDC to "${clientAlias}"`,
			network,
		)
		recordTx(`Mint $${mintUsd} USDC → ${clientAlias}`, mintRes)

		for (const node of nodes) {
			const provAlias = `flow_p${node.index}_${tag}`
			runStellar(
				["keys", "generate", provAlias, "--network", network, "--fund"],
				`Generate & Friendbot-fund provider #${node.index} "${provAlias}"`,
				network,
			)
			const provAddr = resolveKeyAddress(provAlias)
			runStellar(
				[
					"tx",
					"new",
					"change-trust",
					"--source-account",
					provAlias,
					"--line",
					`USDC:${pmAddr}`,
					"--network",
					network,
				],
				`Add USDC:pm trustline for "${provAlias}"`,
				network,
			)
			providerAssignments.push({ alias: provAlias, address: provAddr })
		}
	} else {
		for (let i = 0; i < nodes.length; i++) {
			const alias = DEFAULT_PROVIDER_POOL[i % DEFAULT_PROVIDER_POOL.length]
			providerAssignments.push({ alias, address: getAccount(alias) })
		}
	}

	const countRes = runStellar(
		[
			"contract",
			"invoke",
			"--id",
			adendaContractId,
			"--source-account",
			"pm",
			"--network",
			network,
			"--send",
			"no",
			"--",
			"get_project_count",
		],
		"get_project_count",
		network,
		{ silent: true },
	)
	const expectedPid =
		parseBigIntOutput(countRes.stdout, "get_project_count") + 1n
	const projectMeta = {
		name,
		client: clientAlias,
		description: `Proyecto creado vía CLI (${nodes.length} entregables).`,
	}
	const projectMetaHash = sha256Hex({
		pid: Number(expectedPid),
		...projectMeta,
	})

	const createRes = runStellar(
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
			pmAddr,
			"--funder",
			clientAddr,
			"--arbiter",
			JSON.stringify(arbiterAddr),
			"--payout_mode",
			JSON.stringify(rawOpts.mode),
			"--meta_hash",
			JSON.stringify(projectMetaHash),
		],
		`create_project(admin=pm, funder=${clientAlias}, arbiter=arbiter, mode=${rawOpts.mode}, meta_hash)`,
		network,
	)
	const pid = parseBigIntOutput(createRes.stdout, "create_project")
	recordTx(`create_project #${pid}`, createRes)
	await syncToApi(
		apiUrl,
		"PUT",
		`/api/projects/${pid.toString()}/meta`,
		projectMeta,
	)

	const nowSec = Math.floor(Date.now() / 1000)
	for (let i = 0; i < nodes.length; i++) {
		const n = nodes[i]
		const prov = providerAssignments[i]
		const deadline = nowSec + (30 + i * 15) * DAY_SEC
		const depsJson = JSON.stringify(n.deps)
		const nodeMeta = {
			title: n.title,
			description: `Entregable #${n.index} ($${n.amountUsd} USDC).`,
			evidenceURIs: [] as string[],
		}
		const nodeMetaHash = sha256Hex({
			pid: Number(pid),
			nid: n.index,
			...nodeMeta,
		})

		const addRes = runStellar(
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
				prov.address,
				"--amount",
				n.amountStroops.toString(),
				"--deadline",
				deadline.toString(),
				"--dependencies",
				depsJson,
				"--meta_hash",
				JSON.stringify(nodeMetaHash),
			],
			`add_node #${n.index} "${n.title}" ($${n.amountUsd}, payee=${prov.alias}, deps=${depsJson})`,
			network,
		)
		recordTx(`add_node #${n.index} (${n.title})`, addRes)
		await syncToApi(
			apiUrl,
			"PUT",
			`/api/projects/${pid.toString()}/nodes/${n.index}`,
			nodeMeta,
		)
	}

	const wGenesis = deriveMuxedContractAddress(adendaContractId, pid, 0n)
	const wAdenda1 = deriveMuxedContractAddress(adendaContractId, pid, 1n)

	if (fundUsd && fundUsd > 0) {
		const fundStroops = usdcToStroops(fundUsd)
		const pushRes = runStellar(
			[
				"contract",
				"invoke",
				"--id",
				usdcContractId,
				"--source-account",
				clientAlias,
				"--network",
				network,
				"--",
				"transfer",
				"--from",
				clientAddr,
				"--to",
				wGenesis,
				"--amount",
				fundStroops.toString(),
			],
			`Bell CAP-84 Push: ${clientAlias} → W(${pid}, 0) [$${fundUsd.toLocaleString("en-US")} USDC]`,
			network,
		)
		recordTx(`Bell Push Genesis ($${fundUsd})`, pushRes)

		let remaining = fundStroops
		for (const n of nodes) {
			if (remaining <= 0n) break
			const claimAmt =
				remaining >= n.amountStroops ? n.amountStroops : remaining
			remaining -= claimAmt

			const claimRes = runStellar(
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
					n.index.toString(),
					"--amount",
					claimAmt.toString(),
				],
				`claim_node_deposit #${n.index} "${n.title}" (${formatUsdc(claimAmt)} / ${formatUsdc(n.amountStroops)})`,
				network,
			)
			recordTx(`claim_node_deposit #${n.index}`, claimRes)
		}

		if (pushRes.txHash) {
			await syncToApi(
				apiUrl,
				"POST",
				`/api/projects/${pid.toString()}/deposits`,
				{
					txHash: pushRes.txHash,
					ledger: 0,
					aid: 0,
					muxId: encodeMuxId(pid, 0n).toString(),
					sender: clientAddr,
					amountStroops: fundStroops.toString(),
					status: remaining === 0n ? "claimed" : "detected",
				},
			)
		}

		if (remaining > 0n) {
			console.log(
				`\n  ℹ️  ${formatUsdc(remaining)} remains unallocated in W(${pid}, 0) vault.`,
			)
		}
	}

	console.log(
		"\n═══════════════════════════════════════════════════════════════════",
	)
	console.log(`  ✅ Project "${name}" deployed on Stellar Testnet!`)
	console.log(
		"═══════════════════════════════════════════════════════════════════",
	)
	console.log(`  Project ID (pid) : ${pid.toString()}`)
	console.log(`  Browser URL      : http://localhost:5173/p/${pid.toString()}`)
	console.log(`  Funder           : ${clientAlias} (${clientAddr})`)
	console.log(`  W(${pid}, 0) Genesis : ${wGenesis}`)
	console.log(`  W(${pid}, 1) Adenda  : ${wAdenda1}`)

	console.log("\n  Nodes:")
	for (let i = 0; i < nodes.length; i++) {
		const n = nodes[i]
		const prov = providerAssignments[i]
		console.log(
			`    #${n.index} ${n.title.padEnd(20)} | ${formatUsdc(n.amountStroops).padStart(11)} | deps=${JSON.stringify(n.deps).padEnd(8)} | payee=${prov.alias} (${prov.address})`,
		)
	}

	if (txLinks.length > 0) {
		console.log("\n  Stellar Expert TX Links:")
		for (const tx of txLinks) {
			console.log(
				`    ${tx.label.padEnd(32)} → ${explorerTxUrl(tx.txHash, network)}`,
			)
		}
	}
	console.log(
		"═══════════════════════════════════════════════════════════════════\n",
	)
}

main().catch((err) => {
	console.error(
		`\n✖ Error: ${err instanceof Error ? err.message : String(err)}`,
	)
	process.exit(1)
})
