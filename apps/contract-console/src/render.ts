import { deriveMuxedW } from "./bell.ts";
import { renderSwimlanesHtml } from "./render-lanes.ts";
import { formatUsdc } from "./scval.ts";
import type {
  Actor,
  AppConfig,
  DeliverableView,
  ImpactReport,
  LastBellPush,
  ProjectState,
  TxLogEntry,
} from "./types.ts";

function shortAddr(addr: string): string {
  return addr.length > 12 ? `${addr.slice(0, 6)}..${addr.slice(-4)}` : addr;
}

function aliasFor(actors: Actor[], addr: string): string {
  const found = actors.find((a) => a.publicKey === addr);
  return found ? `${found.alias} (${shortAddr(addr)})` : shortAddr(addr);
}

function nextLaneForNode(n: DeliverableView, hasUnallocated: boolean): string {
  if (n.status === "Draft") {
    return hasUnallocated ? "Operador Bell (credit)" : "Cliente (push W(pid,0))";
  }
  if (n.status === "Funded") return n.blocked ? "Bloqueado por deps" : "Proveedor (submit)";
  if (n.status === "Delivered") return "Cliente (aprobar/disputar)";
  if (n.status === "Disputed") return "Arbitro (resolver)";
  if (n.status === "Approved") return "Proveedor (release)";
  if (n.status === "Released") return "Liquidado";
  return "Cancelado";
}

function formatClock(n: DeliverableView): string {
  if (n.status !== "Delivered" || n.reviewDeadline === 0) return "-";
  const rem = n.reviewDeadline - Math.floor(Date.now() / 1000);
  if (rem <= 0) return "VENCIDO (finalizable)";
  const days = Math.floor(rem / 86400);
  const hrs = Math.floor((rem % 86400) / 3600);
  return `${days}d ${hrs}h`;
}

export function renderOverview(
  el: HTMLElement,
  config: AppConfig,
  actors: Actor[],
  state: ProjectState,
): void {
  const opts =
    state.projectCount === 0
      ? `<option value="0">(Sin proyectos aun)</option>`
      : Array.from({ length: state.projectCount }, (_, i) => i + 1)
          .map(
            (id) =>
              `<option value="${id}" ${id === state.selectedProjectId ? "selected" : ""}>Proyecto #${id}</option>`,
          )
          .join("");

  if (!state.details) {
    el.innerHTML = `
      <div class="row-between">
        <h2>VISTA GENERAL DEL PROYECTO</h2>
        <select id="project-select">${opts}</select>
      </div>
      <p>No hay proyectos en el contrato. Crea uno desde el carril del PM.</p>
    `;
    return;
  }

  const p = state.details;
  const statusTag = p.completed ? "[COMPLETADO]" : p.cancelled ? "[CANCELADO]" : "[ACTIVO]";
  const w0 = deriveMuxedW(config.contractId, p.id, 0);
  const wAm = p.pendingAmendmentId ? deriveMuxedW(config.contractId, p.id, p.pendingAmendmentId) : null;

  const rows =
    state.nodes.length === 0
      ? `<tr><td colspan="8">Sin entregables. El PM puede agregarlos en su carril.</td></tr>`
      : state.nodes
          .map(
            (n) => `
          <tr>
            <td>#${n.id}</td>
            <td>${aliasFor(actors, n.payee)}</td>
            <td>${formatUsdc(n.amount)}</td>
            <td>${formatUsdc(n.fundedAmount)}</td>
            <td>${n.dependencies.length ? n.dependencies.join(",") : "-"}</td>
            <td><strong>${n.status}</strong>${n.blocked ? " [BLOQ]" : ""}</td>
            <td>${formatClock(n)}</td>
            <td>${nextLaneForNode(n, state.unallocatedVault > 0n)}</td>
          </tr>
        `,
          )
          .join("");

  const amBox = state.pendingAmendment
    ? `
      <div class="box mt-8">
        <strong>ADENDA PENDIENTE #${state.pendingAmendment.id}</strong>
        | Firmas: <strong>${state.pendingAmendment.signatures.length}/${state.pendingAmendment.requiredSigners.length}</strong>
        | Fondeo: <strong>${formatUsdc(state.pendingAmendment.fundedSoFar)} / ${formatUsdc(state.pendingAmendment.requiredFunding)} USDC</strong>
        <div class="small">Requeridos: ${state.pendingAmendment.requiredSigners.map((s) => `${aliasFor(actors, s)}${state.pendingAmendment!.signatures.includes(s) ? " [OK]" : " [PEND]"}`).join(" , ")}</div>
      </div>
    `
    : "";

  el.innerHTML = `
    <div class="row-between">
      <h2>VISTA GENERAL DEL PROYECTO #${p.id} <span class="badge-inv">${statusTag}</span></h2>
      <select id="project-select">${opts}</select>
    </div>
    <div class="kpi-line">
      <span>v${p.version}</span>
      <span>Modo: <strong>${p.payoutMode}</strong></span>
      <span>Presupuesto: <strong>${formatUsdc(state.budget)} USDC</strong></span>
      <span>Fondeado: <strong>${formatUsdc(state.funded)} USDC</strong></span>
      <span>Boveda libre (Bell): <strong>${formatUsdc(state.unallocatedVault)} USDC</strong></span>
      <span>Cobertura: <strong>${(state.coverageBps / 100).toFixed(1)}%</strong></span>
    </div>
    <div class="small mt-4">
      PM: ${aliasFor(actors, p.admin)} | Cliente: ${aliasFor(actors, p.funder)} | Arbitro: ${p.arbiter ? aliasFor(actors, p.arbiter) : "Ninguno"}
    </div>
    <div class="small mt-4">
      <div>Bell W(${p.id}, 0): <code>${w0}</code></div>
      ${wAm ? `<div>Bell W(${p.id}, ${p.pendingAmendmentId}): <code>${wAm}</code></div>` : ""}
    </div>
    <table class="mt-8">
      <thead>
        <tr>
          <th>#</th>
          <th>Proveedor</th>
          <th>Monto</th>
          <th>Fondeado</th>
          <th>Deps</th>
          <th>Estado</th>
          <th>Reloj 7d</th>
          <th>Siguiente carril</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    ${amBox}
  `;
}

export function renderImpact(el: HTMLElement, report: ImpactReport | null): void {
  if (!report) {
    el.innerHTML = `
      <h2>IMPACTO DE LA ULTIMA ACCION</h2>
      <p>Ejecuta cualquier accion on-chain desde los carriles para ver el diff de estado, los carriles desbloqueados y el enlace directo a stellar.expert.</p>
    `;
    return;
  }
  const txUrl = `https://stellar.expert/explorer/testnet/tx/${report.txHash}`;
  el.innerHTML = `
    <div class="row-between">
      <h2>IMPACTO DE LA ULTIMA ACCION</h2>
      <a href="${txUrl}" target="_blank" rel="noreferrer">TX ${report.txHash.slice(0, 12)}.. ↗</a>
    </div>
    <div><strong>${report.summary}</strong> (${report.timestamp})</div>
    <div class="mt-4"><strong>Cambios de estado:</strong></div>
    <ul>${report.diffs.map((d) => `<li>${d}</li>`).join("")}</ul>
    <div class="mt-4"><strong>Siguiente impacto en carriles:</strong></div>
    <ul>${(report.unlockedLanes.length ? report.unlockedLanes : ["Sin acciones pendientes en el proyecto actual."]).map((u) => `<li>${u}</li>`).join("")}</ul>
  `;
}

export function renderSwimlanes(
  el: HTMLElement,
  actors: Actor[],
  state: ProjectState,
  lastBellPush: LastBellPush | null,
): void {
  el.innerHTML = renderSwimlanesHtml(actors, state, lastBellPush);
}

export function renderTxLog(el: HTMLElement, logs: TxLogEntry[]): void {
  if (logs.length === 0) {
    el.innerHTML = `<tr><td colspan="5">Sin transacciones registradas todavia.</td></tr>`;
    return;
  }
  el.innerHTML = logs
    .map(
      (l) => `
      <tr>
        <td>${l.time}</td>
        <td>${l.actor}</td>
        <td><code>${l.fn}</code></td>
        <td>${l.impact}</td>
        <td><a href="https://stellar.expert/explorer/testnet/tx/${l.txHash}" target="_blank" rel="noreferrer">${l.txHash.slice(0, 10)}.. ↗</a></td>
      </tr>
    `,
    )
    .join("");
}
