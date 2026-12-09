import { formatUsdc } from "./scval.ts";
import type { Actor, ImpactReport, ProjectState } from "./types.ts";

export function buildImpactReport(
  action: string,
  actor: Actor,
  prevState: ProjectState | null,
  nextState: ProjectState,
  txHash: string,
): ImpactReport {
  const diffs: string[] = [];
  const unlockedLanes: string[] = [];

  if (!prevState || prevState.projectCount !== nextState.projectCount) {
    diffs.push(
      `Proyectos on-chain: ${prevState?.projectCount ?? 0} -> ${nextState.projectCount}`,
    );
  }

  if (prevState && prevState.details && nextState.details) {
    if (prevState.details.version !== nextState.details.version) {
      diffs.push(
        `Version del proyecto: v${prevState.details.version} -> v${nextState.details.version}`,
      );
    }
    if (prevState.budget !== nextState.budget) {
      diffs.push(
        `Presupuesto total: ${formatUsdc(prevState.budget)} -> ${formatUsdc(nextState.budget)} USDC`,
      );
    }
    if (prevState.funded !== nextState.funded) {
      diffs.push(
        `Fondeado en entregables: ${formatUsdc(prevState.funded)} -> ${formatUsdc(nextState.funded)} USDC`,
      );
    }
    if (prevState.unallocatedVault !== nextState.unallocatedVault) {
      diffs.push(
        `Boveda sin asignar (Bell push): ${formatUsdc(prevState.unallocatedVault)} -> ${formatUsdc(nextState.unallocatedVault)} USDC`,
      );
    }
    if (!prevState.details.completed && nextState.details.completed) {
      diffs.push("Proyecto marcado como COMPLETADO.");
    }
    if (!prevState.details.cancelled && nextState.details.cancelled) {
      diffs.push("Proyecto CANCELADO y liquidado.");
    }

    const prevMap = new Map(prevState.nodes.map((n) => [n.id, n]));
    for (const n of nextState.nodes) {
      const old = prevMap.get(n.id);
      if (!old) {
        diffs.push(`Nuevo entregable #${n.id}: ${formatUsdc(n.amount)} USDC [${n.status}]`);
      } else {
        if (old.status !== n.status) {
          diffs.push(`Entregable #${n.id}: ${old.status} -> ${n.status}`);
        }
        if (old.fundedAmount !== n.fundedAmount) {
          diffs.push(
            `Fondeo #${n.id}: ${formatUsdc(old.fundedAmount)} -> ${formatUsdc(n.fundedAmount)} USDC`,
          );
        }
        if (old.amount !== n.amount) {
          diffs.push(
            `Monto #${n.id}: ${formatUsdc(old.amount)} -> ${formatUsdc(n.amount)} USDC`,
          );
        }
      }
    }

    const prevAm = prevState.pendingAmendment;
    const nextAm = nextState.pendingAmendment;
    if (!prevAm && nextAm) {
      diffs.push(
        `Adenda #${nextAm.id} creada (requiere ${nextAm.requiredSigners.length} firmas y ${formatUsdc(nextAm.requiredFunding)} USDC).`,
      );
    } else if (prevAm && nextAm) {
      if (prevAm.signatures.length !== nextAm.signatures.length) {
        diffs.push(
          `Adenda #${nextAm.id} firmas: ${prevAm.signatures.length}/${prevAm.requiredSigners.length} -> ${nextAm.signatures.length}/${nextAm.requiredSigners.length}`,
        );
      }
      if (prevAm.fundedSoFar !== nextAm.fundedSoFar) {
        diffs.push(
          `Adenda #${nextAm.id} fondeo: ${formatUsdc(prevAm.fundedSoFar)} -> ${formatUsdc(nextAm.fundedSoFar)} / ${formatUsdc(nextAm.requiredFunding)} USDC`,
        );
      }
    } else if (prevAm && !nextAm) {
      diffs.push(`Adenda #${prevAm.id} cerrada (ejecutada o cancelada).`);
    }
  }

  if (nextState.details && !nextState.details.cancelled && !nextState.details.completed) {
    if (nextState.nodes.length === 0) {
      unlockedLanes.push("PM: agregar entregables (add_project_deliverable).");
    }
    const hasDraft = nextState.nodes.some((n) => n.status === "Draft" && n.fundedAmount < n.amount);
    if (hasDraft && nextState.unallocatedVault === 0n) {
      unlockedLanes.push("Cliente: enviar USDC a Bell W(pid, 0) para fondear entregables Draft.");
    }
    if (nextState.unallocatedVault > 0n) {
      unlockedLanes.push(
        `Operador Bell: acreditar recibo (${formatUsdc(nextState.unallocatedVault)} USDC sin asignar en boveda).`,
      );
    }
    const readyToSubmit = nextState.nodes.filter((n) => n.status === "Funded" && !n.blocked);
    if (readyToSubmit.length > 0) {
      unlockedLanes.push(
        `Proveedor: entregar trabajo en ${readyToSubmit.map((n) => `#${n.id}`).join(", ")} (submit_deliverable_work).`,
      );
    }
    const delivered = nextState.nodes.filter((n) => n.status === "Delivered");
    if (delivered.length > 0) {
      unlockedLanes.push(
        `Cliente: aprobar o disputar ${delivered.map((n) => `#${n.id}`).join(", ")} (ventana de 7d activa).`,
      );
    }
    const disputed = nextState.nodes.filter((n) => n.status === "Disputed");
    if (disputed.length > 0) {
      unlockedLanes.push(
        `Arbitro: resolver disputa en ${disputed.map((n) => `#${n.id}`).join(", ")} (resolve_deliverable_dispute).`,
      );
    }
    const approved = nextState.nodes.filter((n) => n.status === "Approved");
    if (approved.length > 0) {
      unlockedLanes.push(
        `Proveedor: liberar pago en ${approved.map((n) => `#${n.id}`).join(", ")} (release_approved_payments).`,
      );
    }
    const allReleased =
      nextState.nodes.length > 0 && nextState.nodes.every((n) => n.status === "Released");
    if (allReleased && !nextState.pendingAmendment) {
      unlockedLanes.push("PM / Operador Bell: cerrar proyecto (complete_project).");
    }
    if (nextState.pendingAmendment) {
      const am = nextState.pendingAmendment;
      const missingSigners = am.requiredSigners.filter((s) => !am.signatures.includes(s));
      if (missingSigners.length > 0) {
        unlockedLanes.push(
          `Cliente / Proveedor: firmar Adenda #${am.id} (faltan ${missingSigners.length} firma(s)).`,
        );
      }
      if (am.fundedSoFar < am.requiredFunding) {
        unlockedLanes.push(
          `Cliente -> Bell: fondear diferencia de ${formatUsdc(am.requiredFunding - am.fundedSoFar)} USDC en W(pid, ${am.id}).`,
        );
      }
    }
  }

  if (diffs.length === 0) {
    diffs.push("Transaccion confirmada en Stellar Testnet sin cambios adicionales de estado.");
  }

  return {
    timestamp: new Date().toLocaleTimeString(),
    action,
    actorAlias: actor.alias,
    actorRole: actor.role,
    txHash,
    summary: `${actor.alias} ejecuto ${action}`,
    diffs,
    unlockedLanes,
  };
}
