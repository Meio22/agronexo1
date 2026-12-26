export interface PeriodFilter {
  startDate?: string;
  endDate?: string;
  year?: string;
  months?: string[];
}

/** Normaliza qualquer valor de data para 'YYYY-MM-DD' (aceita date, ISO timestamp ou Date). */
export const normalizeDate = (value: string | Date | null | undefined): string => {
  if (!value) return '';
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(value).slice(0, 10);
};

/** Verifica se a data pertence ao período (intervalo + ano/meses selecionados). */
export const matchesPeriod = (rawDate: string | Date | null | undefined, filter: PeriodFilter): boolean => {
  const date = normalizeDate(rawDate);
  if (!date) return false;

  if (filter.startDate && date < filter.startDate) return false;
  if (filter.endDate && date > filter.endDate) return false;

  const months = filter.months ?? [];
  if (months.length > 0) {
    if (filter.year && date.slice(0, 4) !== filter.year) return false;
    if (!months.includes(date.slice(5, 7))) return false;
  }

  return true;
};

/** Intervalo mínimo que cobre a seleção de meses (usado para consultar o banco). */
export const monthsBounds = (year: string, months: string[]): { start: string; end: string } | null => {
  if (!year || months.length === 0) return null;
  const sorted = [...months].sort();
  const first = Number(sorted[0]);
  const last = Number(sorted[sorted.length - 1]);
  const start = `${year}-${String(first).padStart(2, '0')}-01`;
  const endDate = new Date(Number(year), last, 0);
  return { start, end: normalizeDate(endDate) };
};
