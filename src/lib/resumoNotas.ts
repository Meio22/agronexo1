import type { Nota } from '@/hooks/useCobrancas';
import { centavos, hojeBrasilia } from './cobranca';

/** Notas que não chegaram ao Asaas e foram descartadas ficam só no banco. */
export const visiveis = <T extends Pick<Nota, 'asaas_invoice_id' | 'status'>>(notas: T[]) => notas.filter((n) => n.asaas_invoice_id || n.status !== 'CANCELED');

/** Totais do topo: autorizadas com emissão neste mês, a caminho da prefeitura e com erro. */
export function resumoNotas(notas: Pick<Nota, 'status' | 'valor' | 'data_emissao'>[], hoje = hojeBrasilia()) {
  const grupo = (f: (n: (typeof notas)[number]) => boolean) => { const l = notas.filter(f); return { total: centavos(l.reduce((s, n) => s + Number(n.valor), 0)), qtd: l.length }; };
  return {
    emitido: grupo((n) => n.status === 'AUTHORIZED' && n.data_emissao.startsWith(hoje.slice(0, 7))),
    andamento: grupo((n) => n.status === 'SCHEDULED' || n.status === 'SYNCHRONIZED'),
    erro: grupo((n) => n.status === 'ERROR'),
  };
}

export interface FiltroNotas { status: string; de: string; ate: string; busca: string }
const simples = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** O período é pela data de emissão. */
export function filtrarNotas<T extends Pick<Nota, 'cooperativa_id' | 'numero_nf' | 'status' | 'data_emissao'>>(notas: T[], f: FiltroNotas, nome: (id: string) => string): T[] {
  const q = simples(f.busca.trim());
  return notas.filter((n) => (f.status === 'all' || (f.status === 'ANDAMENTO' ? n.status === 'SCHEDULED' || n.status === 'SYNCHRONIZED' : n.status === f.status)) &&
    (!f.de || n.data_emissao >= f.de) && (!f.ate || n.data_emissao <= f.ate) && (!q || simples(`${nome(n.cooperativa_id)} ${n.numero_nf || ''}`).includes(q)));
}
