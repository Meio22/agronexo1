import { describe, expect, it } from 'vitest';
import { calcularRepasse, faixaDoAno, resumoCota, situacaoParcela, sugerirDescontos, type Divida, type Parcela } from './cota';

const hoje = '2026-12-15';
const p = (o: Partial<Parcela>): Parcela => ({ id: 'x', installment_number: 1, amount: 100, discounted_amount: 0, due_date: '2026-12-20', payment_date: null, payment_method: null, status: 'pending', ...o });

describe('cota', () => {
  it('situação da parcela: vence hoje ainda não é atraso', () => {
    expect(situacaoParcela(p({ due_date: hoje }), hoje)).toBe('mes');
    expect(situacaoParcela(p({ due_date: '2026-12-14' }), hoje)).toBe('atrasada');
    expect(situacaoParcela(p({ due_date: '2027-01-01', status: 'descontar' }), hoje)).toBe('futura');
    expect(situacaoParcela(p({ status: 'paid', payment_method: 'pix' }), hoje)).toBe('paga');
    expect(situacaoParcela(p({ status: 'paid', payment_method: 'repasse' }), hoje)).toBe('descontada');
  });
  it('faixa mostra só o ano pedido e a pior situação do mês', () => {
    const f = faixaDoAno([p({ due_date: '2026-11-10', status: 'paid', amount: 50 }), p({ due_date: '2026-11-10', amount: 50 }), p({ due_date: '2027-01-10' })], 2026, hoje);
    expect(f).toHaveLength(12);
    expect(f[10]).toEqual({ mes: 10, situacao: 'atrasada', valor: 100, saldo: 50 });
    expect(f[0].situacao).toBeNull();
  });
  it('resumo separa pago direto de descontado, inclusive na mesma parcela', () => {
    const r = resumoCota([p({ status: 'paid', discounted_amount: 30, payment_method: 'pix' }), p({ status: 'descontar', discounted_amount: 20.1, due_date: '2026-10-01' }), p({})], hoje);
    expect(r).toEqual({ total: 300, pago: 70, descontado: 50.1, aberto: 179.9, atrasado: 79.9 });
  });
  it('sugere só o marcado e nunca passa do valor da entrega', () => {
    const d = (id: string, saldo: number, marcada = true): Divida => ({ tipo: 'cota', id, nome: '', detalhe: '', saldo, marcada });
    expect(sugerirDescontos([d('a', 100), d('b', 10, false), d('c', 80), d('e', 5)], 150.55)).toEqual({ a: 100, c: 50.55 });
    expect(sugerirDescontos([d('a', 100)], 0)).toEqual({});
  });
  it('repasse em centavos exatos, igual ao banco', () => {
    expect(calcularRepasse(90.5, 2, 10, 5)).toEqual({ base: 181, frete: 18.1, margem: 9.05, final: 153.85 });
    const r = calcularRepasse(33.333, 1.17, 7.5, 5);
    expect(r).toEqual({ base: 39, frete: 2.93, margem: 1.95, final: 34.12 });
  });
});
