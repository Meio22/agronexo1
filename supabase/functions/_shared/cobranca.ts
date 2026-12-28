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

/** Valor em reais com duas casas, sem sobra de ponto flutuante. */
export const centavos = (v: number): number => Math.round(v * 100) / 100;

/** No formato que o Asaas espera. */
export interface Desconto { value: number; dueDateLimitDays: number; type: "PERCENTAGE" | "FIXED" }
export interface Regras { desconto: Desconto | null; juros: number | null; multa: number | null }

export const MAX_PARCELAS = 180;
/** Valor das parcelas a partir do total. Como no Asaas, a sobra dos centavos vai para a última. */
export const valorParcela = (total: number, n: number): number => Math.floor(Math.round(total * 100) / n) / 100;

/** Problema nas regras para um boleto deste valor, ou null. */
export function problemaRegras(r: Regras, valor: number): string | null {
  const d = r.desconto;
  if (d) {
    if (!(d.value > 0)) return "Informe o valor do desconto.";
    if (d.type === "PERCENTAGE" && d.value >= 100) return "O desconto precisa ser menor que 100%.";
    if (d.type === "FIXED" && d.value >= valor) return "O desconto precisa ser menor que o valor do boleto.";
    if (!Number.isInteger(d.dueDateLimitDays) || d.dueDateLimitDays < 0) return "Os dias do desconto precisam ser um número inteiro, a partir de zero.";
  }
  if (r.juros !== null && !(r.juros > 0 && r.juros <= 100)) return "Os juros precisam ficar entre 0 e 100% ao mês.";
  if (r.multa !== null && !(r.multa > 0 && r.multa <= 100)) return "A multa precisa ficar entre 0 e 100%.";
  return null;
}

const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

/** Regras em frases curtas, para a tela e para o e-mail. */
export function textoRegras(r: Regras): string[] {
  const t: string[] = [];
  if (r.desconto) {
    const n = r.desconto.dueDateLimitDays;
    t.push(`Desconto de ${r.desconto.type === "PERCENTAGE" ? pct(r.desconto.value) : reais(r.desconto.value)} pagando até ${n === 0 ? "o vencimento" : `${n} ${n === 1 ? "dia" : "dias"} antes do vencimento`}`);
  }
  if (r.multa) t.push(`Multa de ${pct(r.multa)} após o vencimento`);
  if (r.juros) t.push(`Juros de ${pct(r.juros)} ao mês após o vencimento`);
  return t;
}

/** Endereço da API pelo host informado (tolera os caminhos antigos) e conferência de que a chave é do mesmo ambiente. */
export function ambienteAsaas(url: string, chave: string): { base: string; ambiente: "sandbox" | "producao"; erro: string | null } {
  const daChave = chave.includes("_prod_") ? "producao" : chave.includes("_hmlg_") ? "sandbox" : null;
  const oficial = { producao: "https://api.asaas.com/v3", sandbox: "https://api-sandbox.asaas.com/v3" } as const;
  if (!url.trim()) return { base: oficial[daChave ?? "sandbox"], ambiente: daChave ?? "sandbox", erro: null };
  let host = "";
  try { host = new URL(url.trim()).hostname; } catch { /* tratado abaixo */ }
  if (host === "127.0.0.1") return { base: url.trim().replace(/\/+$/, ""), ambiente: "sandbox", erro: null };
  const ambiente = ["api.asaas.com", "www.asaas.com"].includes(host) ? "producao" : ["api-sandbox.asaas.com", "sandbox.asaas.com"].includes(host) ? "sandbox" : null;
  if (!ambiente) return { base: "", ambiente: daChave ?? "sandbox", erro: "ASAAS_BASE_URL não é um endereço do Asaas. Use https://api-sandbox.asaas.com/v3 (teste) ou https://api.asaas.com/v3 (produção)." };
  const nome = { producao: "produção", sandbox: "teste (Sandbox)" };
  return { base: oficial[ambiente], ambiente, erro: daChave && daChave !== ambiente ? `A chave do Asaas é de ${nome[daChave]}, mas ASAAS_BASE_URL é de ${nome[ambiente]}. Corrija um dos dois nos secrets do Supabase.` : null };
}
