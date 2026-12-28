// Regras de cobrança usadas pela tela do gestor e pelas funções do Asaas. Sem dependências.
export type Ciclo = "MONTHLY" | "QUARTERLY" | "SEMIANNUALLY" | "YEARLY";
export type StatusBoleto = "PENDING" | "RECEIVED" | "CONFIRMED" | "OVERDUE" | "REFUNDED" | "CANCELLED";

export const CICLOS: Record<Ciclo, { nome: string; meses: number }> = {
  MONTHLY: { nome: "Mensal", meses: 1 },
  QUARTERLY: { nome: "Trimestral", meses: 3 },
  SEMIANNUALLY: { nome: "Semestral", meses: 6 },
  YEARLY: { nome: "Anual", meses: 12 },
};

/** Menor valor que o Asaas aceita em boleto. */
export const VALOR_MINIMO = 5;
/** Folga mínima entre a emissão e o primeiro vencimento da assinatura. */
export const DIAS_ANTECEDENCIA = 3;

export const hojeBrasilia = (agora = new Date()): string => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);

const iso = (ano: number, mes0: number, dia: number) => new Date(Date.UTC(ano, mes0, dia)).toISOString().slice(0, 10);

/** Primeiro vencimento no dia escolhido, com a folga mínima para o boleto chegar e ser pago. */
export function primeiroVencimento(dia: number, hoje = hojeBrasilia()): string {
  const [a, m, d] = hoje.split("-").map(Number);
  const minimo = iso(a, m - 1, d + DIAS_ANTECEDENCIA);
  const [ma, mm] = minimo.split("-").map(Number);
  const v = iso(ma, mm - 1, dia);
  return v >= minimo ? v : iso(ma, mm, dia);
}

/** Avança a data de ciclo em ciclo até não estar no passado (assinaturas só vinculadas, sem cobrança no Asaas). */
export function proximaDoCiclo(data: string, ciclo: Ciclo, hoje = hojeBrasilia()): string {
  let [a, m, d] = data.split("-").map(Number);
  let v = data;
  while (v < hoje) { m += CICLOS[ciclo].meses; v = iso(a, m - 1, d); [a, m, d] = v.split("-").map(Number); }
  return v;
}

/** Status do Asaas reduzido aos seis que o sistema usa. */
export function statusBoleto(p: { status?: string; deleted?: boolean }): StatusBoleto {
  if (p.deleted) return "CANCELLED";
  switch (p.status) {
    case "RECEIVED": case "RECEIVED_IN_CASH": case "DUNNING_RECEIVED": return "RECEIVED";
    case "CONFIRMED": return "CONFIRMED";
    case "OVERDUE": case "DUNNING_REQUESTED": return "OVERDUE";
    case "REFUNDED": case "REFUND_REQUESTED": case "REFUND_IN_PROGRESS": return "REFUNDED";
    default: return "PENDING";
  }
}

export const emailValido = (e: unknown): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e ?? "").trim());
export const dataBR = (d: string): string => d.slice(0, 10).split("-").reverse().join("/");
export const reais = (v: number): string => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
