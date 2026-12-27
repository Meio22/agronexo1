import type { Tables } from '@/integrations/supabase/types';
import type { Tone } from '@/lib/memberList';

export type Parcela = Pick<Tables<'cooperative_quota_payments'>, 'id' | 'installment_number' | 'amount' | 'discounted_amount' | 'due_date' | 'payment_date' | 'payment_method' | 'status'>;
export type SituacaoParcela = 'paga' | 'descontada' | 'atrasada' | 'mes' | 'futura';

export const SITUACOES: Record<SituacaoParcela, { nome: string; tone: Tone; cor: string }> = {
  paga: { nome: 'Paga', tone: 'ok', cor: 'bg-green-600 border-green-600 text-white' },
  descontada: { nome: 'Descontada no repasse', tone: 'ok', cor: 'bg-blue-700 border-blue-700 text-white' },
  atrasada: { nome: 'Atrasada', tone: 'bad', cor: 'bg-red-100 border-red-500 text-red-800' },
  mes: { nome: 'A pagar este mês', tone: 'warn', cor: 'bg-yellow-100 border-yellow-500 text-yellow-900' },
  futura: { nome: 'A vencer', tone: 'neutral', cor: 'bg-background border-border text-muted-foreground' },
};
export const FORMAS_PAGAMENTO: Record<string, string> = { pix: 'PIX', transferencia: 'Transferência', transfer: 'Transferência', dinheiro: 'Dinheiro', cash: 'Dinheiro', cheque: 'Cheque', check: 'Cheque', repasse: 'Repasse' };

const cent = (n: number) => Math.round(Number(n) * 100);
/** Soma em centavos, para 0,1 + 0,2 não virar 0,30000000000000004. */
export const somar = <T,>(xs: T[], valor: (x: T) => number) => xs.reduce((s, x) => s + cent(valor(x)), 0) / 100;

export const saldoParcela = (p: Parcela) => (p.status === 'paid' ? 0 : (cent(p.amount) - cent(p.discounted_amount)) / 100);

export function situacaoParcela(p: Parcela, hoje: string): SituacaoParcela {
  if (p.status === 'paid') return p.payment_method === 'repasse' ? 'descontada' : 'paga';
  if (p.due_date < hoje) return 'atrasada';
  return p.due_date.slice(0, 7) === hoje.slice(0, 7) ? 'mes' : 'futura';
}

/** Janeiro a dezembro. Com mais de uma parcela no mês, vale a que mais precisa de atenção. */
export function faixaDoAno(parcelas: Parcela[], ano: number, hoje: string): { mes: number; situacao: SituacaoParcela | null; valor: number; saldo: number }[] {
  const ordem: SituacaoParcela[] = ['atrasada', 'mes', 'futura', 'paga', 'descontada'];
  return Array.from({ length: 12 }, (_, i) => {
    const doMes = parcelas.filter((p) => p.due_date.slice(0, 7) === `${ano}-${String(i + 1).padStart(2, '0')}`);
    const achadas = doMes.map((p) => situacaoParcela(p, hoje));
    return { mes: i, situacao: ordem.find((s) => achadas.includes(s)) ?? null, valor: somar(doMes, (p) => p.amount), saldo: somar(doMes, saldoParcela) };
  });
}

export function resumoCota(parcelas: Parcela[], hoje: string) {
  const descontado = somar(parcelas, (p) => p.discounted_amount);
  const total = somar(parcelas, (p) => p.amount), aberto = somar(parcelas, saldoParcela);
  return { total, aberto, descontado, pago: somar([total, -aberto, -descontado], (n) => n), atrasado: somar(parcelas.filter((p) => situacaoParcela(p, hoje) === 'atrasada'), saldoParcela) };
}

export interface Divida { tipo: 'cota' | 'compra'; id: string; nome: string; detalhe: string; saldo: number; marcada: boolean }
/** Sugere os descontos já marcados, na ordem da lista, sem passar do valor da entrega. */
export function sugerirDescontos(dividas: Divida[], disponivel: number): Record<string, number> {
  let resta = cent(disponivel);
  const r: Record<string, number> = {};
  for (const d of dividas) {
    const v = Math.min(resta, cent(d.saldo));
    if (d.marcada && v > 0) { r[d.id] = v / 100; resta -= v; }
  }
  return r;
}

/** Mesma conta do banco (confirmar_repasse). */
export function calcularRepasse(quantidade: number, preco: number, logistica: number, taxa: number) {
  const arredonda = (n: number) => Math.round(n * 100 + 1e-6) / 100;
  const base = arredonda(quantidade * preco), frete = arredonda((base * logistica) / 100), margem = arredonda((base * taxa) / 100);
  return { base, frete, margem, final: somar([base, -frete, -margem], (n) => n) };
}
