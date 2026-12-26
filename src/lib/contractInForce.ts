export interface ContractPeriod {
  is_active: boolean | null;
  start_date: string | null;
  end_date: string | null;
  delivered_at: string | null;
}

/** Hoje (YYYY-MM-DD) no fuso America/Sao_Paulo. */
export function todaySaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}

/** Contrato em vigência: ativo, não encerrado e com hoje dentro do período (datas inclusivas). */
export function isContractInForce(c: ContractPeriod, today: string = todaySaoPaulo()): boolean {
  if (c.is_active === false) return false;
  if (c.delivered_at) return false;
  if (c.start_date && c.start_date.slice(0, 10) > today) return false;
  if (c.end_date && c.end_date.slice(0, 10) < today) return false;
  return true;
}

export interface ContractTimeline {
  totalDays: number | null;
  daysLeft: number | null;
  elapsedPct: number;
  endingSoon: boolean;
}

const dayNum = (d: string) => Math.round(Date.parse(d.slice(0, 10) + 'T00:00:00Z') / 86400000);

/** Prazo do contrato: dias restantes (inclui hoje até o término), % decorrido e alerta com menos de 30 dias. */
export function contractTimeline(start: string | null, end: string | null, today: string = todaySaoPaulo()): ContractTimeline {
  if (!end) return { totalDays: null, daysLeft: null, elapsedPct: 0, endingSoon: false };
  const t = dayNum(today), e = dayNum(end);
  const daysLeft = Math.max(0, e - t);
  const s = start ? dayNum(start) : null;
  const totalDays = s !== null ? Math.max(1, e - s) : null;
  const elapsedPct = s !== null && totalDays ? Math.min(100, Math.max(0, ((t - s) / totalDays) * 100)) : 0;
  return { totalDays, daysLeft, elapsedPct, endingSoon: daysLeft < 30 };
}
