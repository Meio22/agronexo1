import type { Boleto } from '@/hooks/useCobrancas';
import { hojeBrasilia } from './cobranca';

const pago = (b: Pick<Boleto, 'status'>) => b.status === 'RECEIVED' || b.status === 'CONFIRMED';

/** Totais do topo: recebido no mês do pagamento, a vencer e vencidos. */
export function resumoCobrancas(boletos: Pick<Boleto, 'status' | 'valor' | 'pago_em'>[], hoje = hojeBrasilia()) {
  const mes = hoje.slice(0, 7);
  const grupo = (f: (b: (typeof boletos)[number]) => boolean) => { const l = boletos.filter(f); return { total: l.reduce((s, b) => s + Number(b.valor), 0), qtd: l.length }; };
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
    (!q || simples([nome(b.cooperativa_id), b.descricao, b.email_destino, b.linha_digitavel].filter(Boolean).join(' ')).includes(q)));
}
