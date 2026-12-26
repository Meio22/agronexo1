export type UsageStatus = { percent: number | null; level: "ok" | "alerta" | "bloqueado" | "sem_limite" | "desligado"; blocked: boolean };

/** Regra de limite mensal: null = sem limite; 80% alerta; >= limite bloqueia. */
export function usageStatus(used: number, limit: number | null | undefined, enabled = true, nextQty = 0): UsageStatus {
  if (!enabled) return { percent: null, level: "desligado", blocked: true };
  if (limit === null || limit === undefined) return { percent: null, level: "sem_limite", blocked: false };
  if (limit <= 0) return { percent: 100, level: "bloqueado", blocked: true };
  const percent = Math.round((used / limit) * 100);
  const blocked = used + nextQty > limit || used >= limit;
  return { percent, level: blocked ? "bloqueado" : percent >= 80 ? "alerta" : "ok", blocked };
}
