import { formatUsdc } from "./scval.ts";
import type { Actor, DeliverableView, LastBellPush, ProjectState } from "./types.ts";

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

function disabledAttr(enabled: boolean): string {
  return enabled ? "" : "disabled";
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

function nodeListOptions(list: DeliverableView[], emptyLabel = "(sin entregables)"): string {
  if (list.length === 0) return `<option value="">${emptyLabel}</option>`;
  return list
    .map((n) => `<option value="${n.id}">#${n.id} [${n.status}] ${formatUsdc(n.amount)} USDC</option>`)
    .join("");
}

function explainNotSubmittable(n: DeliverableView, allNodes: DeliverableView[]): string {
  if (n.status === "Draft") {
    return `#${n.id} falta fondeo (Draft)`;
  }
  if ((n.status === "Funded" || n.status === "Disputed") && n.blocked) {
    const unmet = n.dependencies.filter((depId) => {
      const dep = allNodes.find((x) => x.id === depId);
      return !dep || (dep.status !== "Approved" && dep.status !== "Released");
    });
    const depText = unmet.length > 0 ? unmet.map((id) => `#${id}`).join(",") : "dependencias";
    return `#${n.id} espera aprobacion de ${depText}`;
  }
  if (n.status === "Delivered") {
    return `#${n.id} entregado (en revision)`;
  }
  if (n.status === "Approved") {
    return `#${n.id} aprobado (listo para liberar)`;
  }
  if (n.status === "Released") {
    return `#${n.id} liquidado (Released)`;
  }
  return `#${n.id} cancelado`;
}

function renderPmActions(actor: Actor, actors: Actor[], state: ProjectState): string {
  const proj = state.details;
  const isProjAdmin = proj != null && proj.admin === actor.publicKey && !proj.cancelled && !proj.completed;
  const canCreate = actors.some((a) => a.role === "client");
  const genesisLocked = proj != null && (proj.version > 1 || proj.amendmentCount > 0);
  const canAddNode = isProjAdmin && !genesisLocked;
  const canPropose = isProjAdmin && state.nodes.length > 0 && !state.pendingAmendment;
  const canCancelAm = isProjAdmin && state.pendingAmendment != null;
  const allReleased =
    proj != null &&
    !proj.cancelled &&
    !proj.completed &&
    state.nodes.length > 0 &&
    state.nodes.every((n) => n.status === "Released") &&
    !state.pendingAmendment;

  const editableNodes = state.nodes.filter((n) => n.status !== "Released" && n.status !== "Cancelled");
  const amendTargetOptions =
    `<option value="new">+ Nuevo entregable</option>` +
    editableNodes
      .map((n) => `<option value="${n.id}">Editar #${n.id} [${n.status}] ${formatUsdc(n.amount)} USDC</option>`)
      .join("");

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
        <button class="${btnClass(canCreate && !proj)}" data-action="create_project" data-actor="${actor.id}" ${disabledAttr(canCreate)}>Crear</button>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>add_project_deliverable</strong> ${badge(canAddNode)}</div>
      <div class="action-desc">Agrega entregable genesis (v1) con Proveedor, monto USDC y deps (ej: 1,2).</div>
      <div class="form-row">
        <select data-field="provider" ${disabledAttr(canAddNode)}>${actorOptions(actors, "provider")}</select>
        <input data-field="amount" type="number" step="0.01" value="100" placeholder="USDC" ${disabledAttr(canAddNode)} />
        <input data-field="deps" type="text" placeholder="Deps (1,2)" ${disabledAttr(canAddNode)} />
        <button class="${btnClass(canAddNode)}" data-action="add_project_deliverable" data-actor="${actor.id}" ${disabledAttr(canAddNode)}>Agregar</button>
      </div>
      ${genesisLocked ? `<div class="small mt-4">Genesis cerrado: usa propose_scope_amendment</div>` : ""}
    </div>
    <div class="action-box">
      <div class="action-head"><strong>propose_scope_amendment</strong> ${badge(canPropose)}</div>
      <div class="action-desc">Propone adenda para editar monto de un entregable o agregar uno nuevo.</div>
      <div class="form-col">
        <div class="form-row">
          <select data-field="targetNode" ${disabledAttr(canPropose)}>${amendTargetOptions}</select>
          <input data-field="newAmount" type="number" step="0.01" value="150" placeholder="USDC" ${disabledAttr(canPropose)} />
        </div>
        <div class="form-row">
          <select data-field="amendProvider" ${disabledAttr(canPropose)}>${actorOptions(actors, "provider")}</select>
          <input data-field="amendDeps" type="text" placeholder="Deps si es nuevo (1,2)" ${disabledAttr(canPropose)} />
          <button class="${btnClass(canPropose)}" data-action="propose_scope_amendment" data-actor="${actor.id}" ${disabledAttr(canPropose)}>Proponer</button>
        </div>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>cancel_scope_amendment</strong> ${badge(canCancelAm)}</div>
      <div class="action-desc">Cancela la adenda pendiente y reembolsa fondeo parcial si existe.</div>
      <button class="${btnClass(canCancelAm)}" data-action="cancel_scope_amendment" data-actor="${actor.id}" ${disabledAttr(canCancelAm)}>Cancelar Adenda</button>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>complete_project</strong> ${badge(allReleased)}</div>
      <div class="action-desc">Cierra el proyecto cuando todos los entregables estan en Released.</div>
      <button class="${btnClass(allReleased)}" data-action="complete_project" data-actor="${actor.id}" ${disabledAttr(allReleased)}>Completar Proyecto</button>
    </div>
  `;
}

function renderClientActions(actor: Actor, state: ProjectState): string {
  const proj = state.details;
  const isFunder = proj != null && proj.funder === actor.publicKey && !proj.cancelled && !proj.completed;
  const remainingGenesis = state.nodes.reduce((acc, n) => {
    if (n.status === "Cancelled" || n.status === "Released") return acc;
    const diff = n.amount - n.fundedAmount;
    return acc + (diff > 0n ? diff : 0n);
  }, 0n);
  const canGenesisPush = isFunder && remainingGenesis > 0n && !proj?.cancelled && !proj?.completed;
  const am = state.pendingAmendment;
  const remainingAmend =
    am != null && am.requiredFunding > am.fundedSoFar ? am.requiredFunding - am.fundedSoFar : 0n;
  const canAmPush = isFunder && remainingAmend > 0n;
  const canSignAm =
    isFunder &&
    am != null &&
    am.requiredSigners.includes(actor.publicKey) &&
    !am.signatures.includes(actor.publicKey);
  const approvable = state.nodes.filter(
    (n) =>
      (n.status === "Delivered" || n.status === "Funded" || n.status === "Disputed") &&
      n.fundedAmount >= n.amount &&
      !n.blocked,
  );
  const disputable = state.nodes.filter((n) => n.status === "Delivered");
  const canApprove = isFunder && approvable.length > 0;
  const canDispute = isFunder && disputable.length > 0;

  return `
    <div class="action-box">
      <div class="action-head"><strong>USDC.transfer -> Bell W(pid, 0)</strong> ${badge(canGenesisPush)}</div>
      <div class="action-desc">Envia USDC directo a la direccion muxed Bell del proyecto (fondeo genesis).</div>
      <div class="form-row">
        <input data-field="genesisAmount" type="number" step="0.01" value="${remainingGenesis > 0n ? formatUsdc(remainingGenesis) : "0"}" ${disabledAttr(canGenesisPush)} />
        <button class="${btnClass(canGenesisPush)}" data-action="bell_push_genesis" data-actor="${actor.id}" ${disabledAttr(canGenesisPush)}>Enviar W(pid,0)</button>
      </div>
      ${state.nodes.length > 0 && remainingGenesis <= 0n ? `<div class="small mt-4">Genesis 100% fondeado — no requiere mas deposito</div>` : ""}
    </div>
    <div class="action-box">
      <div class="action-head"><strong>USDC.transfer -> Bell W(pid, aid)</strong> ${badge(canAmPush)}</div>
      <div class="action-desc">Envia delta USDC a Bell muxed W(pid, aid) para fondear la adenda activa.</div>
      <div class="form-row">
        <input data-field="amendAmount" type="number" step="0.01" value="${remainingAmend > 0n ? formatUsdc(remainingAmend) : "0"}" ${disabledAttr(canAmPush)} />
        <button class="${btnClass(canAmPush)}" data-action="bell_push_amendment" data-actor="${actor.id}" ${disabledAttr(canAmPush)}>Enviar W(pid,aid)</button>
      </div>
      ${am && remainingAmend <= 0n ? `<div class="small mt-4">Adenda #${am.id} 100% fondeada — no requiere mas deposito</div>` : ""}
    </div>
    <div class="action-box">
      <div class="action-head"><strong>sign_scope_amendment</strong> ${badge(canSignAm)}</div>
      <div class="action-desc">Firma la adenda pendiente como Cliente financiador.</div>
      <button class="${btnClass(canSignAm)}" data-action="sign_scope_amendment" data-actor="${actor.id}" ${disabledAttr(canSignAm)}>Firmar Adenda</button>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>approve_deliverable_work</strong> ${badge(canApprove)}</div>
      <div class="action-desc">Aprueba un entregable para habilitar su liberacion de pago.</div>
      <div class="form-row">
        <select data-field="approveNode" ${disabledAttr(canApprove)}>${nodeListOptions(approvable, "(ninguno aprobable)")}</select>
        <button class="${btnClass(canApprove)}" data-action="approve_deliverable_work" data-actor="${actor.id}" ${disabledAttr(canApprove)}>Aprobar</button>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>open_deliverable_dispute</strong> ${badge(canDispute)}</div>
      <div class="action-desc">Abre disputa sobre un entregable en revision (ventana 7d) para el Arbitro.</div>
      <div class="form-row">
        <select data-field="disputeNode" ${disabledAttr(canDispute)}>${nodeListOptions(disputable, "(ninguno en revision)")}</select>
        <button class="${btnClass(canDispute)}" data-action="open_deliverable_dispute" data-actor="${actor.id}" ${disabledAttr(canDispute)}>Disputar</button>
      </div>
    </div>
  `;
}

function renderRefundSenderOptions(actors: Actor[], state: ProjectState): string {
  const funder = state.details?.funder || "";
  const clients = actors.filter((a) => a.role === "client");
  const opts: string[] = [];
  const seen = new Set<string>();
  if (funder) {
    const found = actors.find((a) => a.publicKey === funder);
    const label = found ? `${found.alias} (${shortAddr(funder)})` : `Funder (${shortAddr(funder)})`;
    opts.push(`<option value="${funder}">${label}</option>`);
    seen.add(funder);
  }
  for (const c of clients) {
    if (seen.has(c.publicKey)) continue;
    opts.push(`<option value="${c.publicKey}">${c.alias} (${shortAddr(c.publicKey)})</option>`);
    seen.add(c.publicKey);
  }
  if (opts.length === 0) {
    return `<option value="">(sin destinatario)</option>`;
  }
  return opts.join("");
}

function renderBellActions(
  actor: Actor,
  actors: Actor[],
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
        : "0";
  const allReleased =
    state.details != null &&
    !state.details.cancelled &&
    !state.details.completed &&
    state.nodes.length > 0 &&
    state.nodes.every((n) => n.status === "Released") &&
    !state.pendingAmendment;

  const refundBox = hasUnallocated
    ? `
    <div class="action-box">
      <div class="action-head"><strong>refund_bell_deposit_receipt</strong> ${badge(true)}</div>
      <div class="action-desc">Reembolsa saldo libre en boveda (${formatUsdc(state.unallocatedVault)} USDC) de vuelta al remitente.</div>
      <div class="form-col">
        <input data-field="refundReceipt" type="text" value="${lastBellPush?.txHash || ""}" placeholder="64-hex txHash receipt" />
        <div class="form-row">
          <select data-field="refundSender">${renderRefundSenderOptions(actors, state)}</select>
          <input data-field="refundAmount" type="number" step="0.01" value="${formatUsdc(state.unallocatedVault)}" placeholder="USDC" />
          <button class="${btnClass(true)}" data-action="refund_bell_deposit_receipt" data-actor="${actor.id}">Reembolsar</button>
        </div>
      </div>
    </div>
    `
    : "";

  return `
    <div class="action-box">
      <div class="action-head"><strong>credit_bell_deposit_receipt</strong> ${badge(hasUnallocated)}</div>
      <div class="action-desc">Acredita el recibo Bell (aid=0 auto-reparte en Drafts; aid>0 fondea adenda).</div>
      <div class="small">Ultimo push capturado: ${lastBellPush ? `${lastBellPush.txHash.slice(0, 16)}.. (aid=${lastBellPush.amendmentId})` : "ninguno"}</div>
      <div class="form-col">
        <input data-field="receipt" type="text" value="${lastBellPush?.txHash || ""}" placeholder="64-hex txHash receipt" ${disabledAttr(hasUnallocated)} />
        <div class="form-row">
          <input data-field="aid" type="number" min="0" value="${defaultAid}" placeholder="aid (0=genesis)" ${disabledAttr(hasUnallocated)} />
          <input data-field="bellAmount" type="number" step="0.01" value="${defaultAmt}" placeholder="USDC" ${disabledAttr(hasUnallocated)} />
          <button class="${btnClass(hasUnallocated)}" data-action="credit_bell_deposit_receipt" data-actor="${actor.id}" ${disabledAttr(hasUnallocated)}>Acreditar</button>
        </div>
      </div>
    </div>
    ${refundBox}
    <div class="action-box">
      <div class="action-head"><strong>complete_project (platform_admin)</strong> ${badge(allReleased)}</div>
      <div class="action-desc">Cierra el proyecto on-chain como autoridad de plataforma.</div>
      <button class="${btnClass(allReleased)}" data-action="complete_project" data-actor="${actor.id}" ${disabledAttr(allReleased)}>Completar Proyecto</button>
    </div>
  `;
}

function renderProviderActions(actor: Actor, state: ProjectState): string {
  const myNodes = state.nodes.filter((n) => n.payee === actor.publicKey);
  const submittable = myNodes.filter((n) => (n.status === "Funded" || n.status === "Disputed") && !n.blocked);
  const notSubmittable = myNodes.filter((n) => !submittable.some((s) => s.id === n.id));
  const blockedNote =
    notSubmittable.length > 0
      ? `<div class="small mt-4">Bloqueados: ${notSubmittable.map((n) => explainNotSubmittable(n, state.nodes)).join(" | ")}</div>`
      : "";

  const am = state.pendingAmendment;
  const canSignAm =
    am != null &&
    am.requiredSigners.includes(actor.publicKey) &&
    !am.signatures.includes(actor.publicKey);

  const nowSec = Math.floor(Date.now() / 1000);
  const finalizable = myNodes.filter(
    (n) => n.status === "Delivered" && n.reviewDeadline > 0 && nowSec >= n.reviewDeadline,
  );
  const inReview = myNodes.filter(
    (n) => n.status === "Delivered" && (n.reviewDeadline === 0 || nowSec < n.reviewDeadline),
  );

  const approvedMine = myNodes.filter((n) => n.status === "Approved");
  const isAllOrNothing = state.details?.payoutMode === "AllOrNothing";
  const activeNodes = state.nodes.filter((n) => n.status !== "Cancelled");
  const allActiveApprovedOrReleased =
    activeNodes.length > 0 && activeNodes.every((n) => n.status === "Approved" || n.status === "Released");
  const allOrNothingBlocked = isAllOrNothing && !allActiveApprovedOrReleased;
  const releasable = allOrNothingBlocked ? [] : approvedMine;

  return `
    <div class="action-box">
      <div class="action-head"><strong>submit_deliverable_work</strong> ${badge(submittable.length > 0)}</div>
      <div class="action-desc">Entrega trabajo en un entregable Funded/Disputed (inicia reloj de 7d).</div>
      <div class="form-row">
        <select data-field="submitNode" ${disabledAttr(submittable.length > 0)}>${nodeListOptions(submittable, "(ningun entregable listo)")}</select>
        <button class="${btnClass(submittable.length > 0)}" data-action="submit_deliverable_work" data-actor="${actor.id}" ${disabledAttr(submittable.length > 0)}>Entregar</button>
      </div>
      ${blockedNote}
    </div>
    <div class="action-box">
      <div class="action-head"><strong>sign_scope_amendment</strong> ${badge(canSignAm)}</div>
      <div class="action-desc">Firma la adenda pendiente como Proveedor afectado.</div>
      <button class="${btnClass(canSignAm)}" data-action="sign_scope_amendment" data-actor="${actor.id}" ${disabledAttr(canSignAm)}>Firmar Adenda</button>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>finalize_deliverable_review (7d)</strong> ${badge(finalizable.length > 0)}</div>
      <div class="action-desc">Auto-aprueba un entregable Delivered tras vencer los 7 dias de revision.</div>
      <div class="form-row">
        <select data-field="finalizeNode" ${disabledAttr(finalizable.length > 0)}>${nodeListOptions(finalizable, "(ninguno vencido)")}</select>
        <button class="${btnClass(finalizable.length > 0)}" data-action="finalize_deliverable_review" data-actor="${actor.id}" ${disabledAttr(finalizable.length > 0)}>Finalizar 7d</button>
      </div>
      ${inReview.length > 0 ? `<div class="small mt-4">En ventana 7d activa: ${inReview.map((n) => `#${n.id}`).join(", ")}</div>` : ""}
    </div>
    <div class="action-box">
      <div class="action-head"><strong>release_approved_payments</strong> ${badge(releasable.length > 0)}</div>
      <div class="action-desc">Libera los fondos USDC desde la boveda hacia el Proveedor para nodos Approved.</div>
      <div class="form-row">
        <select data-field="releaseNode" ${disabledAttr(releasable.length > 0)}>${nodeListOptions(releasable, "(ninguno liberable)")}</select>
        <button class="${btnClass(releasable.length > 0)}" data-action="release_approved_payments" data-actor="${actor.id}" ${disabledAttr(releasable.length > 0)}>Liberar Pago</button>
      </div>
      ${approvedMine.length > 0 && allOrNothingBlocked ? `<div class="small mt-4">Modo AllOrNothing: faltan otros entregables por aprobar</div>` : ""}
    </div>
  `;
}

function renderArbiterActions(actor: Actor, state: ProjectState): string {
  const proj = state.details;
  const isArbiter = proj != null && proj.arbiter === actor.publicKey && !proj.cancelled && !proj.completed;
  const disputed = state.nodes.filter((n) => n.status === "Disputed");
  const canResolve = isArbiter && disputed.length > 0;

  return `
    <div class="action-box">
      <div class="action-head"><strong>resolve_deliverable_dispute</strong> ${badge(canResolve)}</div>
      <div class="action-desc">Resuelve una disputa aprobando el entregable o devolviendolo a Funded.</div>
      <div class="form-row">
        <select data-field="resolveNode" ${disabledAttr(canResolve)}>${nodeListOptions(disputed, "(sin disputas)")}</select>
        <button class="${btnClass(canResolve)}" data-action="resolve_dispute_approve" data-actor="${actor.id}" ${disabledAttr(canResolve)}>Aprobar</button>
        <button class="${btnClass(canResolve)}" data-action="resolve_dispute_return" data-actor="${actor.id}" ${disabledAttr(canResolve)}>Devolver a Funded</button>
      </div>
    </div>
    <div class="action-box">
      <div class="action-head"><strong>cancel_project_and_settle</strong> ${badge(isArbiter)}</div>
      <div class="action-desc">Cancela el proyecto (by_arbiter=true), paga Approved y reembolsa el resto al Cliente.</div>
      <button class="${btnClass(isArbiter)}" data-action="cancel_project_and_settle" data-actor="${actor.id}" ${disabledAttr(isArbiter)}>Cancelar y Liquidar</button>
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
      else if (actor.role === "bell") body = renderBellActions(actor, actors, state, lastBellPush);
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
