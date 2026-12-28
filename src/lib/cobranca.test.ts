import { describe, expect, it } from 'vitest';
import { hojeBrasilia, primeiroVencimento, proximaDoCiclo, statusBoleto } from './cobranca';
import { filtrarBoletos, resumoCobrancas } from './resumoCobrancas';
import { boletoEmail } from '../../supabase/functions/_shared/boletoEmail';

describe('vencimentos', () => {
  it('dá pelo menos 3 dias e passa para o mês seguinte quando preciso', () => {
    expect(primeiroVencimento(10, '2026-12-07')).toBe('2026-12-10');
    expect(primeiroVencimento(10, '2026-12-08')).toBe('2027-01-10');
    expect(primeiroVencimento(1, '2026-12-30')).toBe('2027-02-01');
    expect(primeiroVencimento(28, '2027-02-26')).toBe('2027-03-28');
  });
  it('avança pelo ciclo até hoje', () => {
    expect(proximaDoCiclo('2026-10-10', 'QUARTERLY', '2027-01-11')).toBe('2027-04-10');
    expect(proximaDoCiclo('2027-01-10', 'MONTHLY', '2027-01-10')).toBe('2027-01-10');
  });
  it('usa o dia de Brasília', () => expect(hojeBrasilia(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12-31'));
});

it('reduz os status do Asaas', () => {
  expect(statusBoleto({ status: 'PENDING', deleted: true })).toBe('CANCELLED');
  expect(statusBoleto({ status: 'RECEIVED_IN_CASH' })).toBe('RECEIVED');
  expect(statusBoleto({ status: 'OVERDUE' })).toBe('OVERDUE');
});

const b = (p: object) => ({ id: '1', cooperativa_id: 'c', assinatura_id: null, descricao: 'Mensalidade março', valor: 100, data_vencimento: '2027-03-10', status: 'PENDING', boleto_url: null, invoice_url: null, linha_digitavel: null, email_destino: null, email_enviado_em: null, email_erro: null, pago_em: null, ...p }) as any;

it('resume pelo mês do pagamento em Brasília', () => {
  const r = resumoCobrancas([b({ status: 'RECEIVED', pago_em: '2027-03-01T01:00:00Z' }), b({ status: 'CONFIRMED', pago_em: '2027-03-05T15:00:00Z', valor: 50 }), b({}), b({ status: 'OVERDUE', valor: 30 }), b({ status: 'CANCELLED' })], '2027-03-15');
  expect([r.recebido.total, r.aReceber.total, r.atraso.total]).toEqual([50, 100, 30]);
});

it('filtra por busca sem acento, status pago e período', () => {
  const base = { coop: 'all', status: 'all', de: '', ate: '', busca: '' };
  const l = [b({}), b({ id: '2', status: 'CONFIRMED', data_vencimento: '2027-04-10', descricao: 'Avulso' })];
  const ids = (p: object) => filtrarBoletos(l, { ...base, ...p }, () => 'Coop').map((x) => x.id);
  expect(ids({ busca: 'MARCO' })).toEqual(['1']);
  expect(ids({ status: 'PAGO' })).toEqual(['2']);
  expect(ids({ de: '2027-03-10', ate: '2027-03-31' })).toEqual(['1']);
});

it('o e-mail do boleto não deixa passar HTML nem link estranho', () => {
  const e = boletoEmail({ cooperativa: '<b>X</b>', descricao: null, valor: 'R$ 1', vencimento: '10/03/2027', linha: '123', url: 'javascript:alert(1)' });
  expect(e.html).toContain('&lt;b&gt;X&lt;/b&gt;');
  expect(e.html).not.toContain('javascript:');
  expect(e.text).toContain('Linha digitável: 123');
});
