import { decodeContractError } from "./errors.ts";
import { buildImpactReport } from "./impact.ts";
import { renderImpact, renderOverview, renderSwimlanes, renderTxLog } from "./render.ts";
import {
  addrVal,
  allocationsVal,
  boolVal,
  enumVal,
  formatUsdc,
  hexToBytes32Val,
  i128Val,
  nodeChangeVal,
  optAddrVal,
  scVecVal,
  u64Val,
  u64VecVal,
  usdcToStroops,
  voidVal,
} from "./scval.ts";
import {
  createAndFundActor,
  fetchAccountBalances,
  invokeWrite,
  loadProjectState,
  sendBellPushTransfer,
} from "./stellar.ts";
import type {
  Actor,
  ActorRole,
  AppConfig,
  ImpactReport,
  LastBellPush,
  ProjectState,
  TxLogEntry,
} from "./types.ts";

const ACTORS_KEY = "adenda_console_actors_v1";
const LOG_KEY = "adenda_console_txlog_v1";

let config: AppConfig;
let actors: Actor[] = [];
let txLog: TxLogEntry[] = [];
let projectState: ProjectState;
let lastImpact: ImpactReport | null = null;
let lastBellPush: LastBellPush | null = null;
let selectedProjectId = 0;

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function setStatus(msg: string): void {
  $("status-bar").textContent = msg;
}

function saveStorage(): void {
  localStorage.setItem(ACTORS_KEY, JSON.stringify(actors));
  localStorage.setItem(LOG_KEY, JSON.stringify(txLog.slice(0, 50)));
}

function loadStorage(): void {
  try {
    const a = localStorage.getItem(ACTORS_KEY);
    if (a) actors = JSON.parse(a) as Actor[];
    const l = localStorage.getItem(LOG_KEY);
    if (l) txLog = JSON.parse(l) as TxLogEntry[];
  } catch {
    actors = [];
    txLog = [];
  }
}

function ensureBellActor(): void {
  if (!config.bellOperator.publicKey) return;
  const exists = actors.some((a) => a.role === "bell");
  if (!exists) {
    actors.unshift({
      id: "bell-operator-default",
      alias: "Operador Bell (pm)",
      role: "bell",
      publicKey: config.bellOperator.publicKey,
      secret: config.bellOperator.secret,
      xlm: "0.00",
      usdc: "0.00",
    });
  }
}

function renderAll(): void {
  renderOverview($("overview-panel"), config, actors, projectState);
  renderImpact($("impact-panel"), lastImpact);
  renderSwimlanes($("swimlanes-grid"), actors, projectState, lastBellPush);
  renderTxLog($("tx-log-body"), txLog);
  const sel = document.getElementById("project-select") as HTMLSelectElement | null;
  if (sel) {
    sel.onchange = () => {
      selectedProjectId = Number(sel.value);
      void refreshAll();
    };
  }
}

async function refreshBalances(): Promise<void> {
  await Promise.all(
    actors.map(async (a) => {
      const bal = await fetchAccountBalances(config, a.publicKey);
      a.xlm = bal.xlm;
      a.usdc = bal.usdc;
    }),
  );
  saveStorage();
}

async function refreshAll(): Promise<void> {
  setStatus("Sincronizando estado con Stellar Testnet...");
  try {
    projectState = await loadProjectState(config, selectedProjectId);
    selectedProjectId = projectState.selectedProjectId;
    await refreshBalances();
    renderAll();
    setStatus(`Listo. Proyectos on-chain: ${projectState.projectCount}.`);
  } catch (err) {
    setStatus(`Error al sincronizar: ${String(err)}`);
  }
}

async function addActor(role: ActorRole): Promise<void> {
  const count = actors.filter((a) => a.role === role).length + 1;
  const names: Record<ActorRole, string> = {
    pm: `PM #${count}`,
    client: `Cliente #${count}`,
    bell: `Bell #${count}`,
    provider: `Proveedor #${count}`,
    arbiter: `Arbitro #${count}`,
  };
  const mint = role === "client" ? 20000 : 0;
  setStatus(`Creando ${names[role]} en Testnet (Friendbot + trustline${mint ? " + 20,000 USDC faucet" : ""})...`);
  try {
    const actor = await createAndFundActor(config, role, names[role], mint);
    actors.push(actor);
    saveStorage();
    renderAll();
    setStatus(`${actor.alias} creado (${actor.publicKey.slice(0, 8)}..).`);
  } catch (err) {
    setStatus(`Error creando actor: ${String(err)}`);
  }
}

async function loadQuickDemoSet(): Promise<void> {
  const needed: ActorRole[] = ["pm", "client", "provider", "arbiter"];
  for (const role of needed) {
    if (!actors.some((a) => a.role === role)) {
      await addActor(role);
    }
  }
  await refreshAll();
}

function getLaneInput(lane: HTMLElement, field: string): string {
  const el = lane.querySelector(`[data-field="${field}"]`) as HTMLInputElement | HTMLSelectElement | null;
  return el ? el.value.trim() : "";
}

function computeGenesisAllocations(amountStroops: bigint): Array<[number, bigint]> {
  let remaining = amountStroops;
  const allocs: Array<[number, bigint]> = [];
  for (const n of projectState.nodes) {
    if (remaining <= 0n) break;
    if (n.status === "Released" || n.status === "Cancelled") continue;
    const need = n.amount - n.fundedAmount;
    if (need <= 0n) continue;
    const take = remaining < need ? remaining : need;
    allocs.push([n.id, take]);
    remaining -= take;
  }
  if (remaining !== 0n || allocs.length === 0) {
    throw new Error("El monto no coincide con el saldo Draft pendiente de los entregables");
  }
  return allocs;
}

async function handleAction(action: string, actor: Actor, lane: HTMLElement): Promise<void> {
  const prevState = structuredClone(projectState);
  const pid = projectState.selectedProjectId;
  setStatus(`Ejecutando ${action} como ${actor.alias}...`);

  let txHash = "";
  let fnLabel = action;

  try {
    if (action === "create_project") {
      const client = getLaneInput(lane, "client");
      const arbiter = getLaneInput(lane, "arbiter") || null;
      const mode = getLaneInput(lane, "payoutMode") || "ByDeliverable";
      if (!client) throw new Error("Selecciona un Cliente");
      const res = await invokeWrite(config, actor.secret, config.contractId, "create_project", [
        addrVal(actor.publicKey),
        addrVal(client),
        optAddrVal(arbiter),
        enumVal(mode),
        voidVal(),
      ]);
      txHash = res.txHash;
      if (typeof res.value === "bigint" || typeof res.value === "number") {
        selectedProjectId = Number(res.value);
      }
    } else if (action === "add_project_deliverable") {
      const provider = getLaneInput(lane, "provider");
      const amount = usdcToStroops(getLaneInput(lane, "amount"));
      const depsRaw = getLaneInput(lane, "deps");
      const deps = depsRaw
        ? depsRaw
            .split(",")
            .map((s) => Number(s.trim()))
            .filter((n) => Number.isInteger(n) && n > 0)
        : [];
      const deadline = Math.floor(Date.now() / 1000) + 30 * 86400;
      if (!provider) throw new Error("Selecciona un Proveedor");
      const res = await invokeWrite(config, actor.secret, config.contractId, "add_project_deliverable", [
        u64Val(pid),
        addrVal(provider),
        i128Val(amount),
        u64Val(deadline),
        u64VecVal(deps),
        voidVal(),
      ]);
      txHash = res.txHash;
    } else if (action === "propose_scope_amendment") {
      const targetRaw = getLaneInput(lane, "targetNode");
      const newAmount = usdcToStroops(getLaneInput(lane, "newAmount"));
      let change;
      if (targetRaw === "new") {
        const provider = getLaneInput(lane, "amendProvider");
        if (!provider) throw new Error("Selecciona un Proveedor para el nuevo entregable");
        const depsRaw = getLaneInput(lane, "amendDeps");
        const deps = depsRaw
          ? depsRaw
              .split(",")
              .map((s) => Number(s.trim()))
              .filter((n) => Number.isInteger(n) && n > 0)
          : [];
        const deadline = Math.floor(Date.now() / 1000) + 30 * 86400;
        change = nodeChangeVal({
          target: null,
          payee: provider,
          amount: newAmount,
          deadline,
          dependencies: deps.length > 0 ? deps : null,
        });
      } else {
        const target = Number(targetRaw);
        if (!target) throw new Error("Selecciona un entregable o + Nuevo entregable");
        change = nodeChangeVal({ target, amount: newAmount });
      }
      const res = await invokeWrite(config, actor.secret, config.contractId, "propose_scope_amendment", [
        u64Val(pid),
        scVecVal([change]),
        voidVal(),
      ]);
      txHash = res.txHash;
    } else if (action === "cancel_scope_amendment") {
      const am = projectState.pendingAmendment;
      if (!am) throw new Error("No hay adenda pendiente");
      const res = await invokeWrite(config, actor.secret, config.contractId, "cancel_scope_amendment", [
        u64Val(pid),
        u64Val(am.id),
        addrVal(actor.publicKey),
      ]);
      txHash = res.txHash;
    } else if (action === "complete_project") {
      const secret =
        actor.publicKey === projectState.platformAdmin
          ? actor.secret
          : config.bellOperator.secret || actor.secret;
      const res = await invokeWrite(config, secret, config.contractId, "complete_project", [
        u64Val(pid),
      ]);
      txHash = res.txHash;
    } else if (action === "bell_push_genesis") {
      const remainingGenesis = projectState.nodes.reduce((acc, n) => {
        if (n.status === "Cancelled" || n.status === "Released") return acc;
        const diff = n.amount - n.fundedAmount;
        return acc + (diff > 0n ? diff : 0n);
      }, 0n);
      if (remainingGenesis <= 0n) {
        throw new Error("Genesis 100% fondeado — no requiere mas deposito");
      }
      const amount = usdcToStroops(getLaneInput(lane, "genesisAmount"));
      if (amount > remainingGenesis) {
        throw new Error(
          `El monto excede el saldo genesis pendiente (${formatUsdc(remainingGenesis)} USDC)`,
        );
      }
      const res = await sendBellPushTransfer(config, actor.secret, pid, 0, amount);
      txHash = res.txHash;
      fnLabel = `USDC.transfer -> W(${pid},0)`;
      lastBellPush = { txHash: res.txHash, projectId: pid, amendmentId: 0, amountStroops: amount };
    } else if (action === "bell_push_amendment") {
      const am = projectState.pendingAmendment;
      if (!am) throw new Error("No hay adenda pendiente");
      const remainingAmend =
        am.requiredFunding > am.fundedSoFar ? am.requiredFunding - am.fundedSoFar : 0n;
      if (remainingAmend <= 0n) {
        throw new Error(`Adenda #${am.id} 100% fondeada — no requiere mas deposito`);
      }
      const amount = usdcToStroops(getLaneInput(lane, "amendAmount"));
      if (amount > remainingAmend) {
        throw new Error(
          `El monto excede el saldo pendiente de la adenda (${formatUsdc(remainingAmend)} USDC)`,
        );
      }
      const res = await sendBellPushTransfer(config, actor.secret, pid, am.id, amount);
      txHash = res.txHash;
      fnLabel = `USDC.transfer -> W(${pid},${am.id})`;
      lastBellPush = { txHash: res.txHash, projectId: pid, amendmentId: am.id, amountStroops: amount };
    } else if (action === "credit_bell_deposit_receipt") {
      const receipt = getLaneInput(lane, "receipt");
      const aid = Number(getLaneInput(lane, "aid") || 0);
      const amount = usdcToStroops(getLaneInput(lane, "bellAmount"));
      const allocs = aid === 0 ? computeGenesisAllocations(amount) : [];
      const res = await invokeWrite(config, actor.secret, config.contractId, "credit_bell_deposit_receipt", [
        u64Val(pid),
        u64Val(aid),
        hexToBytes32Val(receipt),
        i128Val(amount),
        allocationsVal(allocs),
      ]);
      txHash = res.txHash;
    } else if (action === "refund_bell_deposit_receipt") {
      const receipt = getLaneInput(lane, "refundReceipt");
      const sender = getLaneInput(lane, "refundSender");
      const amount = usdcToStroops(getLaneInput(lane, "refundAmount"));
      if (!sender) throw new Error("Selecciona un destinatario para el reembolso");
      const res = await invokeWrite(config, actor.secret, config.contractId, "refund_bell_deposit_receipt", [
        u64Val(pid),
        hexToBytes32Val(receipt),
        addrVal(sender),
        i128Val(amount),
      ]);
      txHash = res.txHash;
    } else if (action === "sign_scope_amendment") {
      const am = projectState.pendingAmendment;
      if (!am) throw new Error("No hay adenda pendiente");
      const res = await invokeWrite(config, actor.secret, config.contractId, "sign_scope_amendment", [
        u64Val(pid),
        u64Val(am.id),
        addrVal(actor.publicKey),
      ]);
      txHash = res.txHash;
    } else if (action === "approve_deliverable_work") {
      const nodeId = Number(getLaneInput(lane, "approveNode"));
      if (!nodeId) throw new Error("Selecciona un entregable");
      const res = await invokeWrite(config, actor.secret, config.contractId, "approve_deliverable_work", [
        u64Val(pid),
        u64Val(nodeId),
        addrVal(actor.publicKey),
      ]);
      txHash = res.txHash;
    } else if (action === "open_deliverable_dispute") {
      const nodeId = Number(getLaneInput(lane, "disputeNode"));
      if (!nodeId) throw new Error("Selecciona un entregable");
      const res = await invokeWrite(config, actor.secret, config.contractId, "open_deliverable_dispute", [
        u64Val(pid),
        u64Val(nodeId),
        voidVal(),
      ]);
      txHash = res.txHash;
    } else if (action === "submit_deliverable_work") {
      const nodeId = Number(getLaneInput(lane, "submitNode"));
      if (!nodeId) throw new Error("Selecciona un entregable");
      const res = await invokeWrite(config, actor.secret, config.contractId, "submit_deliverable_work", [
        u64Val(pid),
        u64Val(nodeId),
        voidVal(),
      ]);
      txHash = res.txHash;
    } else if (action === "finalize_deliverable_review") {
      const nodeId = Number(getLaneInput(lane, "finalizeNode"));
      if (!nodeId) throw new Error("Selecciona un entregable");
      const res = await invokeWrite(config, actor.secret, config.contractId, "finalize_deliverable_review", [
        u64Val(pid),
        u64Val(nodeId),
      ]);
      txHash = res.txHash;
    } else if (action === "release_approved_payments") {
      const nodeId = Number(getLaneInput(lane, "releaseNode"));
      if (!nodeId) throw new Error("Selecciona un entregable Approved");
      const res = await invokeWrite(config, actor.secret, config.contractId, "release_approved_payments", [
        u64Val(pid),
        u64VecVal([nodeId]),
      ]);
      txHash = res.txHash;
    } else if (action === "resolve_dispute_approve" || action === "resolve_dispute_return") {
      const nodeId = Number(getLaneInput(lane, "resolveNode"));
      if (!nodeId) throw new Error("Selecciona un entregable en disputa");
      const approve = action === "resolve_dispute_approve";
      const res = await invokeWrite(config, actor.secret, config.contractId, "resolve_deliverable_dispute", [
        u64Val(pid),
        u64Val(nodeId),
        boolVal(approve),
      ]);
      txHash = res.txHash;
    } else if (action === "cancel_project_and_settle") {
      const res = await invokeWrite(config, actor.secret, config.contractId, "cancel_project_and_settle", [
        u64Val(pid),
        boolVal(true),
      ]);
      txHash = res.txHash;
    }

    projectState = await loadProjectState(config, selectedProjectId);
    selectedProjectId = projectState.selectedProjectId;
    await refreshBalances();
    lastImpact = buildImpactReport(fnLabel, actor, prevState, projectState, txHash);
    txLog.unshift({
      time: lastImpact.timestamp,
      actor: actor.alias,
      fn: fnLabel,
      impact: lastImpact.diffs[0] || "Confirmado",
      txHash,
    });
    saveStorage();
    renderAll();
    setStatus(`OK: ${fnLabel} confirmado (${txHash.slice(0, 12)}..).`);
  } catch (err) {
    setStatus(`ERROR en ${action}: ${decodeContractError(err)}`);
  }
}

async function boot(): Promise<void> {
  const res = await fetch("/config.json");
  config = (await res.json()) as AppConfig;

  $("contract-link").setAttribute(
    "href",
    `https://stellar.expert/explorer/testnet/contract/${config.contractId}`,
  );
  $("contract-link").textContent = config.contractId;
  $("usdc-link").setAttribute(
    "href",
    `https://stellar.expert/explorer/testnet/contract/${config.usdcContractId}`,
  );
  $("usdc-link").textContent = config.usdcContractId;

  loadStorage();
  ensureBellActor();
  saveStorage();

  $("btn-refresh").onclick = () => void refreshAll();
  $("btn-add-pm").onclick = () => void addActor("pm");
  $("btn-add-client").onclick = () => void addActor("client");
  $("btn-add-provider").onclick = () => void addActor("provider");
  $("btn-add-arbiter").onclick = () => void addActor("arbiter");
  $("btn-demo-set").onclick = () => void loadQuickDemoSet();
  $("btn-clear-actors").onclick = () => {
    actors = [];
    txLog = [];
    lastImpact = null;
    lastBellPush = null;
    ensureBellActor();
    saveStorage();
    void refreshAll();
  };

  $("swimlanes-grid").addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest("button[data-action]") as HTMLButtonElement | null;
    if (!btn || btn.disabled) return;
    const action = btn.dataset.action || "";
    const actorId = btn.dataset.actor || "";
    const actor = actors.find((a) => a.id === actorId);
    const lane = btn.closest(".lane-card") as HTMLElement | null;
    if (!actor || !lane) return;
    void handleAction(action, actor, lane);
  });

  await refreshAll();
}

void boot();
