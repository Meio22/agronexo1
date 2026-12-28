// Regras das notas de serviço usadas pela tela do gestor e pelas funções do Asaas. Sem dependências externas.
import { hojeBrasilia } from "./cobranca.ts";

export const STATUS_NOTA = ["SCHEDULED", "SYNCHRONIZED", "AUTHORIZED", "PROCESSING_CANCELLATION", "CANCELED", "CANCELLATION_DENIED", "ERROR"] as const;
export type StatusNota = (typeof STATUS_NOTA)[number];

export const ALIQUOTAS = ["iss", "pis", "cofins", "csll", "inss", "ir"] as const;
export type Aliquota = (typeof ALIQUOTAS)[number];

/** Campos opcionais do Asaas: Reforma Tributária e situação de PIS/COFINS de quem não é do Simples. */
export interface ImpostosExtras {
  nbsCode?: string; taxSituationCode?: string; taxClassificationCode?: string; operationIndicatorCode?: string;
  pisCofinsTaxStatus?: string; operationPis?: number; operationCofins?: number;
}
export type Fiscal = Record<Aliquota, number> & {
  municipal_service_id: string | null; municipal_service_code: string | null; municipal_service_name: string; retain_iss: boolean; impostos_extras: ImpostosExtras;
};

/** Situações de PIS/COFINS que valem para venda de serviço. As de alíquota são as que exigem operationPis e operationCofins. */
export const PIS_COFINS: Record<string, { nome: string; aliquota?: boolean }> = {
  STANDARD_TAXABLE_OPERATION: { nome: "01 - Tributável com alíquota básica", aliquota: true },
  DIFFERENTIATED_RATE_TAXABLE_OPERATION: { nome: "02 - Tributável com alíquota diferenciada", aliquota: true },
  ZERO_RATE_TAXABLE_OPERATION: { nome: "06 - Tributável a alíquota zero" },
  EXEMPT_CONTRIBUTION_OPERATION: { nome: "07 - Isenta da contribuição" },
  NON_TAXABLE_OPERATION: { nome: "08 - Sem incidência da contribuição" },
  TAX_SUSPENSION_OPERATION: { nome: "09 - Com suspensão da contribuição" },
  NONE: { nome: "00 - Nenhum" },
};

/** Objeto taxes do Asaas. É também o retrato das alíquotas guardado na nota. */
export function impostosAsaas(f: Fiscal): Record<string, unknown> {
  const { pisCofinsTaxStatus: st, operationPis, operationCofins, ...codigos } = f.impostos_extras || {};
  const usados = Object.fromEntries(Object.entries(codigos).filter(([, v]) => v !== undefined && String(v).trim() !== ""));
  const situacao = st ? {
    pisCofinsTaxStatus: st,
    operationPis: PIS_COFINS[st]?.aliquota ? operationPis ?? null : st === "ZERO_RATE_TAXABLE_OPERATION" ? 0 : null,
    operationCofins: PIS_COFINS[st]?.aliquota ? operationCofins ?? null : st === "ZERO_RATE_TAXABLE_OPERATION" ? 0 : null,
  } : {};
  return { retainIss: f.retain_iss, ...Object.fromEntries(ALIQUOTAS.map((k) => [k, Number(f[k]) || 0])), ...usados, ...situacao };
}

/** Problema nas regras fiscais, ou null. */
export function problemaFiscal(f: Fiscal): string | null {
  if (!f.municipal_service_name.trim() || !(f.municipal_service_id || f.municipal_service_code?.trim())) return "Escolha o serviço municipal ou informe o código e o nome dele.";
  if (ALIQUOTAS.some((k) => !(f[k] >= 0 && f[k] <= 100))) return "As alíquotas precisam estar entre 0 e 100.";
  const x = f.impostos_extras || {};
  if (x.pisCofinsTaxStatus && PIS_COFINS[x.pisCofinsTaxStatus]?.aliquota && !(Number(x.operationPis) > 0 && Number(x.operationCofins) > 0)) return "Com esta situação de PIS/COFINS, informe as alíquotas de PIS e COFINS da operação.";
  return null;
}

export interface Endereco { address?: string | null; address_number?: string | null; address_complement?: string | null; neighborhood?: string | null; city?: string | null; state?: string | null; zip_code?: string | null }
/** O que falta no endereço para a prefeitura aceitar a nota. */
export function faltaEndereco(o: Endereco): string[] {
  const vazio = (v?: string | null) => !v?.trim();
  return [
    vazio(o.address) && "endereço", vazio(o.address_number) && "número", vazio(o.neighborhood) && "bairro",
    vazio(o.city) && "município", vazio(o.state) && "UF", (o.zip_code || "").replace(/\D/g, "").length !== 8 && "CEP",
  ].filter((x): x is string => !!x);
}

/** Mês e ano do vencimento ou, sem boleto, de hoje. */
export const competencia = (data?: string | null, hoje = hojeBrasilia()): string => { const [a, m] = (data || hoje).split("-"); return `${m}/${a}`; };

/** Texto padrão com {plano} e {competencia} preenchidos. Sem plano, vale a descrição do boleto. */
export function descricaoPadrao(modelo: string, d: { plano?: string | null; vencimento?: string | null; boleto?: string | null }): string {
  if (/\{plano\}/i.test(modelo) && !d.plano && d.boleto) return d.boleto;
  return modelo.replace(/\{plano\}/gi, d.plano || "").replace(/\{competencia\}/gi, competencia(d.vencimento)).replace(/ {2,}/g, " ").trim();
}

/** Valor do serviço: o do boleto, sem juros, multa ou desconto do pagamento. */
export const valorServico = (b: { valor: number; original_value?: number | null }): number => Number(b.original_value ?? b.valor);

export const notaPronta = (n: { status: string; pdf_url?: string | null; xml_url?: string | null }): boolean => n.status === "AUTHORIZED" && !!n.pdf_url && !!n.xml_url;
export const podeCancelarNota = (s: StatusNota): boolean => ["SCHEDULED", "AUTHORIZED", "CANCELLATION_DENIED", "ERROR"].includes(s);
