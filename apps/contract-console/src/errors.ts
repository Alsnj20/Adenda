const ADENDA_ERRORS: Record<number, string> = {
  101: "Proyecto no encontrado (#101).",
  102: "Entregable no encontrado en el proyecto (#102).",
  103: "Adenda no encontrada en el proyecto (#103).",
  201: "Ciclo detectado en las dependencias de entregables (#201).",
  202: "Una dependencia indicada no existe en el proyecto (#202).",
  203: "Dependencia aun no aprobada o liberada (#203).",
  301: "La cuenta no es firmante requerido de esta adenda (#301).",
  302: "Esta cuenta ya firmo la adenda (#302).",
  303: "La adenda o recibo ya fue ejecutado anteriormente (#303).",
  304: "Cambio de adenda invalido, vacio o sobre entregable cerrado (#304).",
  305: "Cuenta no autorizada para ejecutar esta accion (#305).",
  306: "Monto invalido: debe ser positivo y sin desbordamiento (#306).",
  307: "Fecha limite invalida: debe ser futura (#307).",
  308: "Ya existe una adenda pendiente sin ejecutar (#308).",
  309: "Genesis cerrado tras la primera adenda; usa propose_scope_amendment (#309).",
  401: "El entregable no esta en un estado fondeado accionable para esta operacion (#401).",
  402: "El deposito excede el monto pendiente requerido (#402).",
  403: "La boveda no tiene suficiente saldo libre (no asignado) (#403).",
  405: "La ventana de revision de 7 dias aun no ha vencido (#405).",
  406: "La ventana de revision de 7 dias ya vencio (#406).",
  407: "El entregable no se encuentra en disputa (#407).",
  408: "Hay entregas o disputas activas que bloquean la cancelacion (#408).",
  409: "El proyecto no tiene suficiente saldo asignado (#409).",
  410: "Modo AllOrNothing: todos los entregables activos deben estar aprobados antes de liberar (#410).",
  411: "Comision (fee bps) invalida: no puede exceder 500 bps (#411).",
};

export function decodeContractError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const match =
    raw.match(/Error\(Contract,\s*#(\d+)\)/i) ||
    raw.match(/Contract(?:Error)?[^\d]*#?(\d{3})\b/i);
  if (match) {
    const code = Number(match[1]);
    const decoded = ADENDA_ERRORS[code];
    if (decoded) return decoded;
  }
  return raw;
}
