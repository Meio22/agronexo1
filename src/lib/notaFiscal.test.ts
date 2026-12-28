import { describe, expect, it } from 'vitest';
import { Fiscal, competencia, descricaoPadrao, faltaEndereco, impostosAsaas, notaPronta, problemaFiscal, valorServico } from './notaFiscal';
import { filtrarNotas, resumoNotas, visiveis } from './resumoNotas';

const f: Fiscal = { municipal_service_id: '10', municipal_service_code: null, municipal_service_name: '1.05', retain_iss: true, iss: 2, pis: 0, cofins: 0, csll: 0, inss: 0, ir: 1.5, impostos_extras: {} };
const n = (p: object) => ({ id: '1', cooperativa_id: 'a', asaas_invoice_id: 'inv', numero_nf: null, status: 'AUTHORIZED', valor: 10, data_emissao: '2026-12-10', ...p }) as any;

describe('nota fiscal', () => {
  it('monta os impostos no formato do Asaas', () => {
    expect(impostosAsaas(f)).toEqual({ retainIss: true, iss: 2, pis: 0, cofins: 0, csll: 0, inss: 0, ir: 1.5 });
    const x = (e: Fiscal['impostos_extras']) => impostosAsaas({ ...f, impostos_extras: e });
    expect(x({ nbsCode: '1.01', taxSituationCode: ' ' })).toMatchObject({ nbsCode: '1.01' });
    expect(x({ taxSituationCode: ' ' })).not.toHaveProperty('taxSituationCode');
    expect(x({ pisCofinsTaxStatus: 'STANDARD_TAXABLE_OPERATION', operationPis: 0.65, operationCofins: 3 })).toMatchObject({ operationPis: 0.65, operationCofins: 3 });
    expect(x({ pisCofinsTaxStatus: 'ZERO_RATE_TAXABLE_OPERATION', operationPis: 5 })).toMatchObject({ operationPis: 0, operationCofins: 0 });
    expect(x({ pisCofinsTaxStatus: 'NON_TAXABLE_OPERATION', operationPis: 5 })).toMatchObject({ operationPis: null, operationCofins: null });
  });
  it('confere as regras fiscais', () => {
    expect(problemaFiscal(f)).toBeNull();
    expect(problemaFiscal({ ...f, municipal_service_id: null })).toMatch(/serviço municipal/);
    expect(problemaFiscal({ ...f, iss: NaN })).toMatch(/alíquotas/);
    expect(problemaFiscal({ ...f, impostos_extras: { pisCofinsTaxStatus: 'STANDARD_TAXABLE_OPERATION' } })).toMatch(/PIS e COFINS/);
  });
  it('preenche plano e competência', () => {
    expect(competencia('2027-01-10')).toBe('01/2027');
    expect(descricaoPadrao('Plano {plano}, {competencia}', { plano: 'Pro', vencimento: '2027-01-10' })).toBe('Plano Pro, 01/2027');
    expect(descricaoPadrao('Plano {plano}', { boleto: 'Treinamento' })).toBe('Treinamento');
    expect(descricaoPadrao('Licença {competencia}', { boleto: 'x', vencimento: '2027-02-01' })).toBe('Licença 02/2027');
  });
  it('aponta o que falta no endereço', () => {
    expect(faltaEndereco({})).toEqual(['endereço', 'número', 'bairro', 'município', 'UF', 'CEP']);
    expect(faltaEndereco({ address: 'Rua A', address_number: 'S/N', neighborhood: 'Centro', city: 'São Luís', state: 'MA', zip_code: '65.000-000' })).toEqual([]);
  });
  it('usa o valor original do boleto pago com juros ou desconto', () => {
    expect(valorServico({ valor: 105, original_value: 100 })).toBe(100);
    expect(valorServico({ valor: 100, original_value: null })).toBe(100);
  });
  it('só envia com PDF e XML', () => {
    expect(notaPronta({ status: 'AUTHORIZED', pdf_url: 'p', xml_url: null })).toBe(false);
    expect(notaPronta({ status: 'AUTHORIZED', pdf_url: 'p', xml_url: 'x' })).toBe(true);
  });
  it('resume e filtra', () => {
    const l = [n({}), n({ data_emissao: '2026-11-30' }), n({ status: 'SCHEDULED', valor: 5 }), n({ status: 'SYNCHRONIZED', valor: 7 }), n({ status: 'ERROR', cooperativa_id: 'b', numero_nf: '77' })];
    const r = resumoNotas(l, '2026-12-28');
    expect([r.emitido.total, r.emitido.qtd, r.andamento.total, r.erro.qtd]).toEqual([10, 1, 12, 1]);
    const nome = (id: string) => (id === 'a' ? 'São João' : 'Outra');
    const q = (p: object) => filtrarNotas(l, { status: 'all', de: '', ate: '', busca: '', ...p }, nome).length;
    expect([q({ busca: 'sao' }), q({ busca: '77' }), q({ status: 'ANDAMENTO' }), q({ de: '2026-12-01' })]).toEqual([4, 1, 2, 4]);
    expect(visiveis([n({ asaas_invoice_id: null, status: 'CANCELED' }), n({ status: 'CANCELED' })])).toHaveLength(1);
  });
});
