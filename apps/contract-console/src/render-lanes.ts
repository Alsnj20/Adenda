import { formatUsdc } from "./scval.ts";
import type { Actor, LastBellPush, ProjectState } from "./types.ts";

const ROLE_LABELS: Record<Actor["role"], string> = {
  pm: "PM",
  client: "CLIENTE",
  bell: "OPERADOR BELL",
  provider: "PROVEEDOR",
  arbiter: "ARBITRO",
};

function shortAddr(addr: string): string {
  return addr.length > 12 ? `${addr.slice(0, 6)}..${addr.slice(-4)}` : addr;
}

function badge(active: boolean): string {
  return active ? `<span class="badge-inv">[ACTIVO]</span>` : `<span class="badge">[espera]</span>`;
}

function btnClass(active: boolean): string {
  return active ? "btn btn-inv" : "btn";
}

function actorOptions(actors: Actor[], role: Actor["role"], includeNone = false): string {
  const list = actors.filter((a) => a.role === role);
  const base = includeNone ? `<option value="">-- Ninguno --</option>` : "";
  if (list.length === 0 && !includeNone) {
    return `<option value="">(agrega ${ROLE_LABELS[role]})</option>`;
  }
  return (
    base +
    list
      .map((a) => `<option value="${a.publicKey}">${a.alias} (${shortAddr(a.publicKey)})</option>`)
      .join("")
  );
}

function nodeOptions(state: ProjectState, filterFn?: (n: ProjectState["nodes"][number]) => boolean): string {
  const list = filterFn ? state.nodes.filter(filterFn) : state.nodes;
  if (list.length === 0) return `<option value="">(sin entregables)</option>`;
  return list
    .map((n) => `<option value="${n.id}">#${n.id} [${n.status}] ${formatUsdc(n.amount)} USDC</option>`)
    .join("");
}

function renderPmActions(actor: Actor, actors: Actor[], state: ProjectState): string {
  const proj = state.details;
  const isProjAdmin = proj != null && proj.admin === actor.publicKey && !proj.cancelled && !proj.completed;
  const canCreate = actors.some((a) => a.role === "client");
  const canAddNode = isProjAdmin && proj.version === 1 && proj.amendmentCount === 0;
  const canPropose = isProjAdmin && state.nodes.length > 0 && !state.pendingAmendment;
  const canCancelAm = isProjAdmin && state.pendingAmendment != null;
  const allReleased =
    proj != null &&
    !proj.cancelled &&
    !proj.completed &&
    state.nodes.length > 0 &&
    state.nodes.every((n) => n.status === "Released") &&
    !state.pendingAmendment;

  return `
    <div class="action-box">
      <div class="action-head"><strong>create_project</strong> ${badge(canCreate && !proj)}</div>
      <div class="action-desc">Crea proyecto on-chain y asigna Cliente, Arbitro y modo de pago.</div>
      <div class="form-row">
        <select data-field="client">${actorOptions(actors, "client")}</select>
        <select data-field="arbiter">${actorOptions(actors, "arbiter", true)}</select>
        <select data-field="payoutMode">
          <option value="ByDeliverable">ByDeliverable</option>
          <option value="AllOrNothing">AllOrNothing</option>
        </select>
        <button class="${btnClass(canCreate && !proj)}" data-action="create_project" data-actor="${actor.id}">Crear</button>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>add_project_deliverable</strong> ${badge(canAddNode)}</div>
      <div class="action-desc">Agrega entregable genesis (v1) con Proveedor, monto USDC y deps (ej: 1,2).</div>
      <div class="form-row">
        <select data-field="provider">${actorOptions(actors, "provider")}</select>
        <input data-field="amount" type="number" step="0.01" value="100" placeholder="USDC" />
        <input data-field="deps" type="text" placeholder="Deps (1,2)" />
        <button class="${btnClass(canAddNode)}" data-action="add_project_deliverable" data-actor="${actor.id}">Agregar</button>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>propose_scope_amendment</strong> ${badge(canPropose)}</div>
      <div class="action-desc">Propone adenda cambiando el monto de un entregable existente.</div>
      <div class="form-row">
        <select data-field="targetNode">${nodeOptions(state)}</select>
        <input data-field="newAmount" type="number" step="0.01" value="150" placeholder="Nuevo USDC" />
        <button class="${btnClass(canPropose)}" data-action="propose_scope_amendment" data-actor="${actor.id}">Proponer</button>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>cancel_scope_amendment</strong> ${badge(canCancelAm)}</div>
      <div class="action-desc">Cancela la adenda pendiente y reembolsa fondeo parcial si existe.</div>
      <button class="${btnClass(canCancelAm)}" data-action="cancel_scope_amendment" data-actor="${actor.id}">Cancelar Adenda</button>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>complete_project</strong> ${badge(allReleased)}</div>
      <div class="action-desc">Cierra el proyecto cuando todos los entregables estan en Released.</div>
      <button class="${btnClass(allReleased)}" data-action="complete_project" data-actor="${actor.id}">Completar Proyecto</button>
    </div>
  `;
}

function renderClientActions(actor: Actor, state: ProjectState): string {
  const proj = state.details;
  const isFunder = proj != null && proj.funder === actor.publicKey && !proj.cancelled && !proj.completed;
  const draftUnfunded = state.nodes.reduce(
    (acc, n) => acc + (n.status === "Draft" && n.fundedAmount < n.amount ? n.amount - n.fundedAmount : 0n),
    0n,
  );
  const canGenesisPush = isFunder && draftUnfunded > 0n;
  const am = state.pendingAmendment;
  const amMissing = am && am.fundedSoFar < am.requiredFunding ? am.requiredFunding - am.fundedSoFar : 0n;
  const canAmPush = isFunder && amMissing > 0n;
  const canSignAm =
    isFunder &&
    am != null &&
    am.requiredSigners.includes(actor.publicKey) &&
    !am.signatures.includes(actor.publicKey);
  const approvable = state.nodes.filter(
    (n) => (n.status === "Delivered" || n.status === "Funded" || n.status === "Disputed") && n.fundedAmount >= n.amount && !n.blocked,
  );
  const disputable = state.nodes.filter((n) => n.status === "Delivered");

  return `
    <div class="action-box">
      <div class="action-head"><strong>USDC.transfer -> Bell W(pid, 0)</strong> ${badge(canGenesisPush)}</div>
      <div class="action-desc">Envia USDC directo a la direccion muxed Bell del proyecto (fondeo genesis).</div>
      <div class="form-row">
        <input data-field="genesisAmount" type="number" step="0.01" value="${draftUnfunded > 0n ? formatUsdc(draftUnfunded) : "100"}" />
        <button class="${btnClass(canGenesisPush)}" data-action="bell_push_genesis" data-actor="${actor.id}">Enviar W(pid,0)</button>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>USDC.transfer -> Bell W(pid, aid)</strong> ${badge(canAmPush)}</div>
      <div class="action-desc">Envia delta USDC a Bell muxed W(pid, aid) para fondear la adenda activa.</div>
      <div class="form-row">
        <input data-field="amendAmount" type="number" step="0.01" value="${amMissing > 0n ? formatUsdc(amMissing) : "50"}" />
        <button class="${btnClass(canAmPush)}" data-action="bell_push_amendment" data-actor="${actor.id}">Enviar W(pid,aid)</button>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>sign_scope_amendment</strong> ${badge(canSignAm)}</div>
      <div class="action-desc">Firma la adenda pendiente como Cliente financiador.</div>
      <button class="${btnClass(canSignAm)}" data-action="sign_scope_amendment" data-actor="${actor.id}">Firmar Adenda</button>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>approve_deliverable_work</strong> ${badge(isFunder && approvable.length > 0)}</div>
      <div class="action-desc">Aprueba un entregable para habilitar su liberacion de pago.</div>
      <div class="form-row">
        <select data-field="approveNode">${nodeOptions(state, (n) => n.status === "Delivered" || n.status === "Funded" || n.status === "Disputed")}</select>
        <button class="${btnClass(isFunder && approvable.length > 0)}" data-action="approve_deliverable_work" data-actor="${actor.id}">Aprobar</button>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>open_deliverable_dispute</strong> ${badge(isFunder && disputable.length > 0)}</div>
      <div class="action-desc">Abre disputa sobre un entregable en revision (ventana 7d) para el Arbitro.</div>
      <div class="form-row">
        <select data-field="disputeNode">${nodeOptions(state, (n) => n.status === "Delivered")}</select>
        <button class="${btnClass(isFunder && disputable.length > 0)}" data-action="open_deliverable_dispute" data-actor="${actor.id}">Disputar</button>
      </div>
    </div>
  `;
}

function renderBellActions(
  actor: Actor,
  state: ProjectState,
  lastBellPush: LastBellPush | null,
): string {
  const hasUnallocated = state.details != null && state.unallocatedVault > 0n;
  const defaultAid = lastBellPush?.amendmentId ?? (state.pendingAmendment ? state.pendingAmendment.id : 0);
  const defaultAmt =
    lastBellPush && lastBellPush.amountStroops > 0n
      ? formatUsdc(lastBellPush.amountStroops)
      : state.unallocatedVault > 0n
        ? formatUsdc(state.unallocatedVault)
        : "100";
  const allReleased =
    state.details != null &&
    !state.details.cancelled &&
    !state.details.completed &&
    state.nodes.length > 0 &&
    state.nodes.every((n) => n.status === "Released") &&
    !state.pendingAmendment;

  return `
    <div class="action-box">
      <div class="action-head"><strong>credit_bell_deposit_receipt</strong> ${badge(hasUnallocated)}</div>
      <div class="action-desc">Acredita el recibo Bell (aid=0 auto-reparte en Drafts; aid>0 fondea adenda).</div>
      <div class="small">Ultimo push capturado: ${lastBellPush ? `${lastBellPush.txHash.slice(0, 16)}.. (aid=${lastBellPush.amendmentId})` : "ninguno"}</div>
      <div class="form-col">
        <input data-field="receipt" type="text" value="${lastBellPush?.txHash || ""}" placeholder="64-hex txHash receipt" />
        <div class="form-row">
          <input data-field="aid" type="number" min="0" value="${defaultAid}" placeholder="aid (0=genesis)" />
          <input data-field="bellAmount" type="number" step="0.01" value="${defaultAmt}" placeholder="USDC" />
          <button class="${btnClass(hasUnallocated)}" data-action="credit_bell_deposit_receipt" data-actor="${actor.id}">Acreditar</button>
        </div>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>complete_project (platform_admin)</strong> ${badge(allReleased)}</div>
      <div class="action-desc">Cierra el proyecto on-chain como autoridad de plataforma.</div>
      <button class="${btnClass(allReleased)}" data-action="complete_project" data-actor="${actor.id}">Completar Proyecto</button>
    </div>
  `;
}

function renderProviderActions(actor: Actor, state: ProjectState): string {
  const myNodes = state.nodes.filter((n) => n.payee === actor.publicKey);
  const submittable = myNodes.filter((n) => (n.status === "Funded" || n.status === "Disputed") && !n.blocked);
  const am = state.pendingAmendment;
  const canSignAm =
    am != null &&
    am.requiredSigners.includes(actor.publicKey) &&
    !am.signatures.includes(actor.publicKey);
  const nowSec = Math.floor(Date.now() / 1000);
  const finalizable = myNodes.filter((n) => n.status === "Delivered" && n.reviewDeadline > 0 && nowSec >= n.reviewDeadline);
  const releasable = myNodes.filter((n) => n.status === "Approved");

  return `
    <div class="action-box">
      <div class="action-head"><strong>submit_deliverable_work</strong> ${badge(submittable.length > 0)}</div>
      <div class="action-desc">Entrega trabajo en un entregable Funded/Disputed (inicia reloj de 7d).</div>
      <div class="form-row">
        <select data-field="submitNode">${nodeOptions(state, (n) => n.payee === actor.publicKey)}</select>
        <button class="${btnClass(submittable.length > 0)}" data-action="submit_deliverable_work" data-actor="${actor.id}">Entregar</button>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>sign_scope_amendment</strong> ${badge(canSignAm)}</div>
      <div class="action-desc">Firma la adenda pendiente como Proveedor afectado.</div>
      <button class="${btnClass(canSignAm)}" data-action="sign_scope_amendment" data-actor="${actor.id}">Firmar Adenda</button>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>finalize_deliverable_review (7d)</strong> ${badge(finalizable.length > 0)}</div>
      <div class="action-desc">Auto-aprueba un entregable Delivered tras vencer los 7 dias de revision.</div>
      <div class="form-row">
        <select data-field="finalizeNode">${nodeOptions(state, (n) => n.status === "Delivered")}</select>
        <button class="${btnClass(finalizable.length > 0)}" data-action="finalize_deliverable_review" data-actor="${actor.id}">Finalizar 7d</button>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>release_approved_payments</strong> ${badge(releasable.length > 0)}</div>
      <div class="action-desc">Libera los fondos USDC desde la boveda hacia el Proveedor para nodos Approved.</div>
      <div class="form-row">
        <select data-field="releaseNode">${nodeOptions(state, (n) => n.status === "Approved")}</select>
        <button class="${btnClass(releasable.length > 0)}" data-action="release_approved_payments" data-actor="${actor.id}">Liberar Pago</button>
      </div>
    </div>
  `;
}

function renderArbiterActions(actor: Actor, state: ProjectState): string {
  const proj = state.details;
  const isArbiter = proj != null && proj.arbiter === actor.publicKey && !proj.cancelled && !proj.completed;
  const disputed = state.nodes.filter((n) => n.status === "Disputed");

  return `
    <div class="action-box">
      <div class="action-head"><strong>resolve_deliverable_dispute</strong> ${badge(isArbiter && disputed.length > 0)}</div>
      <div class="action-desc">Resuelve una disputa aprobando el entregable o devolviendolo a Funded.</div>
      <div class="form-row">
        <select data-field="resolveNode">${nodeOptions(state, (n) => n.status === "Disputed")}</select>
        <button class="${btnClass(isArbiter && disputed.length > 0)}" data-action="resolve_dispute_approve" data-actor="${actor.id}">Aprobar</button>
        <button class="${btnClass(isArbiter && disputed.length > 0)}" data-action="resolve_dispute_return" data-actor="${actor.id}">Devolver a Funded</button>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>cancel_project_and_settle</strong> ${badge(isArbiter)}</div>
      <div class="action-desc">Cancela el proyecto (by_arbiter=true), paga Approved y reembolsa el resto al Cliente.</div>
      <button class="${btnClass(isArbiter)}" data-action="cancel_project_and_settle" data-actor="${actor.id}">Cancelar y Liquidar</button>
    </div>
  `;
}

export function renderSwimlanesHtml(
  actors: Actor[],
  state: ProjectState,
  lastBellPush: LastBellPush | null,
): string {
  if (actors.length === 0) {
    return `<div class="box">No hay actores cargados. Usa la barra superior para agregar actores o cargar el Set Demo Rapido.</div>`;
  }
  return actors
    .map((actor) => {
      let body = "";
      if (actor.role === "pm") body = renderPmActions(actor, actors, state);
      else if (actor.role === "client") body = renderClientActions(actor, state);
      else if (actor.role === "bell") body = renderBellActions(actor, state, lastBellPush);
      else if (actor.role === "provider") body = renderProviderActions(actor, state);
      else body = renderArbiterActions(actor, state);

      const expert = `https://stellar.expert/explorer/testnet/account/${actor.publicKey}`;
      return `
        <section class="lane-card" data-lane="${actor.id}">
          <div class="lane-header">
            <div>
              <strong>${actor.alias}</strong>
              <span class="badge">[${ROLE_LABELS[actor.role]}]</span>
            </div>
            <a href="${expert}" target="_blank" rel="noreferrer">${shortAddr(actor.publicKey)} ↗</a>
          </div>
          <div class="lane-bal">XLM: <strong>${actor.xlm}</strong> | USDC: <strong>${actor.usdc}</strong></div>
          <div class="lane-actions">${body}</div>
        </section>
      `;
    })
    .join("");
}
