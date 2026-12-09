import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  TransactionBuilder,
  rpc,
  scValToNative,
  xdr,
} from "../../app-lib/sdk.ts";
import { deriveMuxedW } from "./bell.ts";
import { i128Val, u64Val } from "./scval.ts";
import type {
  Actor,
  ActorRole,
  AmendmentView,
  AppConfig,
  DeliverableView,
  NodeStatusName,
  ProjectDetails,
  ProjectState,
} from "./types.ts";

const HORIZON_URL = "https://horizon-testnet.stellar.org";
const FRIENDBOT_URL = "https://friendbot.stellar.org";

function parseEnum(val: unknown): string {
  if (Array.isArray(val) && val.length > 0) {
    return String(val[0]);
  }
  return String(val ?? "");
}

function asBigInt(val: unknown): bigint {
  if (typeof val === "bigint") return val;
  if (typeof val === "number") return BigInt(val);
  if (typeof val === "string" && val.length > 0) return BigInt(val);
  return 0n;
}

export async function invokeRead(
  config: AppConfig,
  contractId: string,
  method: string,
  args: xdr.ScVal[] = [],
): Promise<unknown> {
  const server = new rpc.Server(config.rpcUrl);
  const contract = new Contract(contractId);
  const dummy = new Account(config.bellOperator.publicKey, "0");
  const tx = new TransactionBuilder(dummy, {
    fee: BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) {
    const errText = "error" in sim ? String(sim.error) : "Simulation failed";
    throw new Error(`${method}: ${errText}`);
  }
  return scValToNative(sim.result.retval);
}

export async function invokeWrite(
  config: AppConfig,
  signerSecret: string,
  contractId: string,
  method: string,
  args: xdr.ScVal[] = [],
): Promise<{ value: unknown; txHash: string }> {
  const kp = Keypair.fromSecret(signerSecret);
  const server = new rpc.Server(config.rpcUrl);
  const account = await server.getAccount(kp.publicKey());
  const contract = new Contract(contractId);
  const rawTx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(rawTx);
  if (!rpc.Api.isSimulationSuccess(sim)) {
    const errText = "error" in sim ? String(sim.error) : "Simulation error";
    throw new Error(`${method}: ${errText}`);
  }
  const prepared = rpc.assembleTransaction(rawTx, sim).build();
  prepared.sign(kp);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") {
    throw new Error(`${method}: transaccion rechazada por RPC`);
  }
  for (let i = 0; i < 40; i++) {
    const res = await server.getTransaction(sent.hash);
    if (res.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      const value = res.returnValue ? scValToNative(res.returnValue) : null;
      return { value, txHash: sent.hash };
    }
    if (res.status === rpc.Api.GetTransactionStatus.FAILED) {
      throw new Error(`${method}: fallo en ledger (${sent.hash})`);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${method}: timeout esperando confirmacion (${sent.hash})`);
}

export async function sendBellPushTransfer(
  config: AppConfig,
  clientSecret: string,
  projectId: number,
  amendmentId: number,
  amountStroops: bigint,
): Promise<{ value: unknown; txHash: string; muxedW: string }> {
  const kp = Keypair.fromSecret(clientSecret);
  const muxedW = deriveMuxedW(config.contractId, projectId, amendmentId);
  const res = await invokeWrite(config, clientSecret, config.usdcContractId, "transfer", [
    new Address(kp.publicKey()).toScVal(),
    Address.fromString(muxedW).toScVal(),
    i128Val(amountStroops),
  ]);
  return { ...res, muxedW };
}

export async function fetchAccountBalances(
  config: AppConfig,
  publicKey: string,
): Promise<{ xlm: string; usdc: string }> {
  try {
    const res = await fetch(`${HORIZON_URL}/accounts/${publicKey}`);
    if (!res.ok) return { xlm: "0.00", usdc: "0.00" };
    const data = (await res.json()) as {
      balances?: Array<{
        asset_type: string;
        asset_code?: string;
        asset_issuer?: string;
        balance: string;
      }>;
    };
    let xlm = "0.00";
    let usdc = "0.00";
    for (const b of data.balances || []) {
      if (b.asset_type === "native") {
        xlm = Number(b.balance).toFixed(2);
      } else if (b.asset_code === "USDC" && b.asset_issuer === config.usdcIssuer) {
        usdc = Number(b.balance).toFixed(2);
      }
    }
    return { xlm, usdc };
  } catch {
    return { xlm: "0.00", usdc: "0.00" };
  }
}

async function submitChangeTrust(config: AppConfig, kp: Keypair): Promise<void> {
  const server = new rpc.Server(config.rpcUrl);
  const account = await server.getAccount(kp.publicKey());
  const issuer = Keypair.fromPublicKey(config.usdcIssuer);
  const line = xdr.ChangeTrustAsset.assetTypeCreditAlphanum4(
    new xdr.AlphaNum4({
      assetCode: new Uint8Array([85, 83, 68, 67]),
      issuer: issuer.xdrPublicKey(),
    }),
  );
  const op = new xdr.Operation({
    sourceAccount: null,
    body: xdr.OperationBody.changeTrust(
      new xdr.ChangeTrustOp({
        line,
        limit: xdr.Int64.fromString("9223372036854775807"),
      }),
    ),
  });
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(op)
    .setTimeout(60)
    .build();
  tx.sign(kp);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") {
    throw new Error("changeTrust rechazado");
  }
  for (let i = 0; i < 30; i++) {
    const res = await server.getTransaction(sent.hash);
    if (res.status === rpc.Api.GetTransactionStatus.SUCCESS) return;
    if (res.status === rpc.Api.GetTransactionStatus.FAILED) {
      throw new Error("changeTrust fallo");
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

export async function createAndFundActor(
  config: AppConfig,
  role: ActorRole,
  alias: string,
  mintUsdcAmount = 0,
): Promise<Actor> {
  const kp = Keypair.random();
  const fb = await fetch(`${FRIENDBOT_URL}?addr=${kp.publicKey()}`);
  if (!fb.ok) {
    throw new Error("Friendbot fallo al fondear cuenta");
  }
  await submitChangeTrust(config, kp);
  if (mintUsdcAmount > 0) {
    const resp = await fetch("/api/mint-usdc", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ to: kp.publicKey(), amountUsdc: mintUsdcAmount }),
    });
    if (!resp.ok) {
      const err = await resp.text();
      throw new Error(`Mint USDC fallo: ${err}`);
    }
  }
  const bal = await fetchAccountBalances(config, kp.publicKey());
  return {
    id: crypto.randomUUID(),
    alias,
    role,
    publicKey: kp.publicKey(),
    secret: kp.secret(),
    xlm: bal.xlm,
    usdc: bal.usdc,
  };
}

export async function loadProjectState(
  config: AppConfig,
  selectedProjectId: number,
): Promise<ProjectState> {
  const [countRaw, cfgRaw] = await Promise.all([
    invokeRead(config, config.contractId, "get_project_count"),
    invokeRead(config, config.contractId, "get_contract_config"),
  ]);
  const projectCount = Number(asBigInt(countRaw));
  const cfg = cfgRaw as { platform_admin?: string };
  const platformAdmin = String(cfg?.platform_admin || config.bellOperator.publicKey);
  const pid =
    projectCount === 0
      ? 0
      : selectedProjectId >= 1 && selectedProjectId <= projectCount
        ? selectedProjectId
        : projectCount;

  if (pid === 0) {
    return {
      projectCount: 0,
      selectedProjectId: 0,
      details: null,
      budget: 0n,
      funded: 0n,
      projectAllocated: 0n,
      vaultBalance: 0n,
      unallocatedVault: 0n,
      coverageBps: 0,
      atRisk: 0,
      nodes: [],
      pendingAmendment: null,
      platformAdmin,
    };
  }

  const [detailsRaw, dashRaw] = await Promise.all([
    invokeRead(config, config.contractId, "get_project_details", [u64Val(pid)]),
    invokeRead(config, config.contractId, "get_project_dashboard", [u64Val(pid)]),
  ]);

  const d = detailsRaw as Record<string, unknown>;
  const details: ProjectDetails = {
    id: Number(asBigInt(d.id)),
    admin: String(d.admin),
    funder: String(d.funder),
    arbiter: d.arbiter ? String(d.arbiter) : null,
    token: String(d.token),
    payoutMode: parseEnum(d.payout_mode) === "AllOrNothing" ? "AllOrNothing" : "ByDeliverable",
    version: Number(asBigInt(d.version)),
    nodeCount: Number(asBigInt(d.node_count)),
    amendmentCount: Number(asBigInt(d.amendment_count)),
    pendingAmendmentId: d.pending_amendment_id != null ? Number(asBigInt(d.pending_amendment_id)) : null,
    cancelled: Boolean(d.cancelled),
    completed: Boolean(d.completed),
  };

  const dash = dashRaw as Record<string, unknown>;
  const rawNodes = (dash.nodes as Array<Record<string, unknown>>) || [];
  const nodes: DeliverableView[] = rawNodes.map((n) => ({
    id: Number(asBigInt(n.id)),
    payee: String(n.payee),
    amount: asBigInt(n.amount),
    fundedAmount: asBigInt(n.funded_amount),
    deadline: Number(asBigInt(n.deadline)),
    dependencies: ((n.dependencies as unknown[]) || []).map((x) => Number(asBigInt(x))),
    status: parseEnum(n.status) as NodeStatusName,
    blocked: Boolean(n.blocked),
    deliveredAt: Number(asBigInt(n.delivered_at)),
    reviewDeadline: Number(asBigInt(n.review_deadline)),
  }));

  let pendingAmendment: AmendmentView | null = null;
  if (details.pendingAmendmentId != null) {
    const aRaw = (await invokeRead(config, config.contractId, "get_amendment_details", [
      u64Val(pid),
      u64Val(details.pendingAmendmentId),
    ])) as Record<string, unknown>;
    pendingAmendment = {
      id: Number(asBigInt(aRaw.id)),
      projectId: Number(asBigInt(aRaw.project_id)),
      baseVersion: Number(asBigInt(aRaw.base_version)),
      requiredSigners: ((aRaw.required_signers as unknown[]) || []).map(String),
      signatures: ((aRaw.signatures as unknown[]) || []).map(String),
      requiredFunding: asBigInt(aRaw.required_funding),
      fundedSoFar: asBigInt(aRaw.funded_so_far),
      executed: Boolean(aRaw.executed),
    };
  }

  return {
    projectCount,
    selectedProjectId: pid,
    details,
    budget: asBigInt(dash.budget),
    funded: asBigInt(dash.funded),
    projectAllocated: asBigInt(dash.project_allocated),
    vaultBalance: asBigInt(dash.vault_balance),
    unallocatedVault: asBigInt(dash.unallocated_vault),
    coverageBps: Number(dash.coverage_bps || 0),
    atRisk: Number(dash.at_risk || 0),
    nodes,
    pendingAmendment,
    platformAdmin,
  };
}
