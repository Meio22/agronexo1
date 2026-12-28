import type { Boleto } from '@/hooks/useCobrancas';
import { centavos, hojeBrasilia } from './cobranca';

const pago = (b: Pick<Boleto, 'status'>) => b.status === 'RECEIVED' || b.status === 'CONFIRMED';

/** Diferença entre o que foi pago e o valor original: positiva com juros e multa, negativa com desconto. */
export const diferenca = (b: Pick<Boleto, 'status' | 'valor' | 'original_value'>) => (pago(b) && b.original_value !== null ? centavos(Number(b.valor) - Number(b.original_value)) : 0);

/** Totais do topo: recebido no mês do pagamento, a vencer e vencidos. Emissões não confirmadas pelo Asaas ficam de fora. */
export function resumoCobrancas(todos: Pick<Boleto, 'status' | 'valor' | 'original_value' | 'pago_em' | 'asaas_payment_id'>[], hoje = hojeBrasilia()) {
  const mes = hoje.slice(0, 7);
  const boletos = todos.filter((b) => b.asaas_payment_id);
  const grupo = (f: (b: (typeof boletos)[number]) => boolean) => { const l = boletos.filter(f); return { total: centavos(l.reduce((s, b) => s + Number(b.valor), 0)), diferenca: centavos(l.reduce((s, b) => s + diferenca(b), 0)), qtd: l.length }; };
  return {
    recebido: grupo((b) => pago(b) && !!b.pago_em && hojeBrasilia(new Date(b.pago_em)).startsWith(mes)),
    aReceber: grupo((b) => b.status === 'PENDING'),
    atraso: grupo((b) => b.status === 'OVERDUE'),
  };
}

export interface FiltroBoletos { coop: string; status: string; de: string; ate: string; busca: string }
const simples = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** O período é pela data de vencimento. */
export function filtrarBoletos<T extends Boleto>(boletos: T[], f: FiltroBoletos, nome: (id: string) => string): T[] {
  const q = simples(f.busca.trim());
  return boletos.filter((b) =>
    (f.coop === 'all' || b.cooperativa_id === f.coop) &&
    (f.status === 'all' || (f.status === 'PAGO' ? pago(b) : b.status === f.status)) &&
    (!f.de || b.data_vencimento >= f.de) && (!f.ate || b.data_vencimento <= f.ate) &&
    (!q || simples([nome(b.cooperativa_id), b.descricao, b.email_destino, b.identification_field, b.external_reference].filter(Boolean).join(' ')).includes(q)));
}
