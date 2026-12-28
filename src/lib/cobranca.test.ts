import { describe, expect, it } from 'vitest';
import { ambienteAsaas, hojeBrasilia, primeiroVencimento, problemaRegras, proximaDoCiclo, statusBoleto, textoRegras } from './cobranca';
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

const b = (p: object) => ({ id: '1', cooperativa_id: 'c', assinatura_id: null, descricao: 'Mensalidade março', valor: 100, data_vencimento: '2027-03-10', status: 'PENDING', original_value: null, asaas_payment_id: 'pay', external_reference: 'AGRO-COOP-1', bank_slip_url: null, invoice_url: null, identification_field: null, email_destino: null, email_enviado_em: null, email_erro: null, pago_em: null, ...p }) as any;

it('resume pelo mês do pagamento em Brasília', () => {
  const r = resumoCobrancas([b({ status: 'RECEIVED', pago_em: '2027-03-01T01:00:00Z' }), b({ status: 'CONFIRMED', pago_em: '2027-03-05T15:00:00Z', valor: 50, original_value: 45 }), b({}), b({ asaas_payment_id: null, valor: 999 }), b({ status: 'OVERDUE', valor: 30 }), b({ status: 'CANCELLED' })], '2027-03-15');
  expect([r.recebido.total, r.aReceber.total, r.atraso.total]).toEqual([50, 100, 30]);
  expect(r.recebido.diferenca).toBe(5);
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
  const e = boletoEmail({ cooperativa: '<b>X</b>', descricao: null, valor: 'R$ 1', vencimento: '10/03/2027', linha: '123', pdfUrl: 'javascript:alert(1)' });
  expect(e.html).toContain('&lt;b&gt;X&lt;/b&gt;');
  expect(e.html).not.toContain('javascript:');
  expect(e.text).toContain('Linha digitável: 123');
});

it('confere se a chave e o endereço do Asaas são do mesmo ambiente', () => {
  expect(ambienteAsaas('https://api.asaas.com/api/v3', '$aact_prod_x')).toEqual({ base: 'https://api.asaas.com/v3', ambiente: 'producao', erro: null });
  expect(ambienteAsaas('https://sandbox.asaas.com/api/v3/', '$aact_hmlg_x')).toEqual({ base: 'https://api-sandbox.asaas.com/v3', ambiente: 'sandbox', erro: null });
  expect(ambienteAsaas('', '$aact_prod_x').ambiente).toBe('producao');
  expect(ambienteAsaas('https://api.asaas.com/v3', '$aact_hmlg_x').erro).toContain('de teste');
  expect(ambienteAsaas('https://api-sandbox.asaas.com/v3', '$aact_prod_x').erro).toContain('de produção');
  expect(ambienteAsaas('https://asaas.com.golpe.net/v3', '$aact_prod_x').erro).toContain('não é um endereço');
});

it('valida e descreve desconto, juros e multa', () => {
  const r = { desconto: { value: 10, dueDateLimitDays: 5, type: 'PERCENTAGE' as const }, juros: 1, multa: 2 };
  expect(problemaRegras(r, 100)).toBeNull();
  expect(problemaRegras({ ...r, desconto: { value: 100, dueDateLimitDays: 0, type: 'FIXED' } }, 100)).toContain('menor que o valor');
  expect(textoRegras(r)).toEqual(['Desconto de 10% pagando até 5 dias antes do vencimento', 'Multa de 2% após o vencimento', 'Juros de 1% ao mês após o vencimento']);
});

it('o e-mail do carnê lista as parcelas e só fala de Pix quando há chave', () => {
  const d = { cooperativa: 'X', descricao: 'Plano', valor: 'R$ 10', vencimento: '10/03/2027', linha: '123', pdfUrl: 'https://a.b/c', faturaUrl: 'https://a.b/f', parcelas: Array.from({ length: 30 }, (_, i) => ({ numero: i + 1, vencimento: '10/03/2027', valor: 'R$ 10' })) };
  const e = boletoEmail(d);
  expect(e.subject).toContain('30 parcelas');
  expect(e.html).toContain('E mais 6 parcelas');
  expect(e.html).toContain('Baixar Boleto em PDF');
  expect(e.html).toContain('Acessar Fatura Online');
  expect(e.html).not.toContain('Pix');
  expect(boletoEmail({ ...d, pix: true }).text).toContain('QR Code');
});
