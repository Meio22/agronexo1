import { describe, expect, it } from 'vitest';
import { cobertura, comDivisao, dividir, emAndamento, erroDaVenda, firmada, formDaVenda, itemVazio, mesesDoPeriodo, situacao, vendaDaChamada, vendaParaGravar, vendaVazia, type FormVenda, type ItemBanco, type Venda } from './vendas';

const v = (o: Partial<Venda> = {}): Venda => ({
  id: 'v', name: 'Contrato 1', type: 'Cooperação', description: null, is_active: true, created_at: '', updated_at: '', contract_file_path: null, start_date: '2026-02-01', end_date: '2026-04-30', total_value: 1000, organization_id: 'o', delivered_at: null,
  etapa: 'contrato', forma: 'Contrato', canal: null, cliente_id: null, numero: null, assinado_em: null, chamada: null, radar_chamada_id: null, prazo_resposta: null, encerrada_em: null, ...o,
});
const it1 = (o: Partial<ItemBanco> = {}): ItemBanco => ({ id: 'i', contract_id: 'v', product_type: 'Alface', unit: 'kg', quantity: 100, used_quantity: 0, value_per_unit: 5, total_value: 500, notes: 'n', organization_id: 'o', created_at: '', updated_at: '', contract_product_months: [], ...o });
const form = (o: Partial<FormVenda> = {}): FormVenda => comDivisao({ ...vendaVazia(), cliente_id: 'c', start_date: '2026-06-10', end_date: '2026-08-05', itens: [itemVazio({ product_type: 'Alface', quantidade: '100', preco: '5,50' })], ...o });

describe('meses e divisão', () => {
  it('lista os meses do período, inclusive na virada do ano', () => {
    expect(mesesDoPeriodo('2026-11-15', '2027-01-02')).toEqual(['2026-11-01', '2026-12-01', '2027-01-01']);
    expect(mesesDoPeriodo('2026-03-01', '2026-02-01')).toEqual([]);
  });
  it('divide sem perder nada', () => {
    expect(Object.values(dividir(100, ['a', 'b', 'c']))).toEqual([34, 33, 33]);
    const d = Object.values(dividir(10.55, ['a', 'b', 'c']));
    expect(d.reduce((a, b) => a + b, 0)).toBeCloseTo(10.55, 6);
    expect(dividir(0, ['a'])).toEqual({});
  });
  it('pula as férias, e só redivide o que é automático', () => {
    expect(form({ ferias: true }).itens[0].meses).toEqual({ '2026-06-01': '50', '2026-08-01': '50' });
    const manual = form({ itens: [itemVazio({ product_type: 'A', quantidade: '10', auto: false, meses: { '2026-06-01': '10' } })] });
    expect(manual.itens[0].meses).toEqual({ '2026-06-01': '10' });
  });
});

describe('conferência da venda', () => {
  it('aceita completa e aponta o que falta', () => {
    expect(erroDaVenda(form(), false)).toBeNull();
    expect(erroDaVenda(form({ cliente_id: '' }), false)).toMatch(/cliente/);
    expect(erroDaVenda(form({ etapa: 'contrato' }), false)).toMatch(/número/);
    expect(erroDaVenda(form({ end_date: '2026-01-01' }), false)).toMatch(/fim/);
    expect(erroDaVenda(form({ itens: [] }), false)).toMatch(/item/);
    expect(erroDaVenda(form({ clienteNovo: { nome: 'Pref', documento: '123', municipio: '', uf: '' } }), false)).toMatch(/inválido/);
  });
  it('confere a soma dos meses, também depois de encurtar o período', () => {
    const f = form(); f.itens[0] = { ...f.itens[0], auto: false };
    expect(erroDaVenda({ ...f, end_date: '2026-07-31' }, false)).toMatch(/soma dos meses/);
    expect(erroDaVenda({ ...f, end_date: '' }, false)).toMatch(/início e o fim/);
  });
  it('cotação e demanda podem ir sem preço; pedido não', () => {
    const itens = [itemVazio({ product_type: 'Alface', quantidade: '1' })];
    expect(erroDaVenda(form({ itens }), false)).toBeNull();
    expect(erroDaVenda(form({ itens, etapa: 'pedido' }), false)).toMatch(/preço/);
  });
  it('não aceita menos que o entregue nem produto repetido', () => {
    expect(erroDaVenda(form({ itens: [itemVazio({ product_type: 'A', quantidade: '5', usado: 6 })] }), false)).toMatch(/entregues/);
    expect(erroDaVenda(form({ itens: [itemVazio({ product_type: 'A', quantidade: '5' }), itemVazio({ product_type: 'á', quantidade: '5' })] }), false)).toMatch(/mais de uma vez/);
  });
});

describe('contratos que já existiam', () => {
  it('abrem e gravam com os mesmos valores', () => {
    const f = formDaVenda(v(), [it1()]);
    expect(erroDaVenda(f, true)).toBeNull();
    const { dados, itens } = vendaParaGravar(f, '');
    expect(dados).toMatchObject({ name: 'Contrato 1', total_value: 1000, start_date: '2026-02-01', end_date: '2026-04-30', etapa: 'contrato', canal: null });
    expect(itens).toEqual([{ id: 'i', product_type: 'Alface', unit: 'kg', quantity: 100, value_per_unit: 5, notes: 'n', meses: {} }]);
  });
  it('sem itens e sem valor também abrem', () => {
    const f = formDaVenda(v({ total_value: null }), []);
    expect(erroDaVenda(f, true)).toBeNull();
    expect(vendaParaGravar(f, '').dados.total_value).toBeNull();
  });
  it('valor igual à soma acompanha os itens', () => expect(formDaVenda(v({ total_value: 500 }), [it1()]).valor).toBe(''));
});

describe('etapas', () => {
  it('só contrato e execução são firmadas', () => {
    expect(['demanda', 'pedido', 'contrato', 'alocado'].map((etapa) => firmada({ etapa }))).toEqual([false, false, true, true]);
    expect(emAndamento(v({ etapa: 'demanda', is_active: false }))).toBe(true);
    expect(emAndamento(v({ is_active: false }))).toBe(false);
    expect(situacao(v({ etapa: 'demanda', forma: 'Cotação', is_active: false })).texto).toBe('Cotação');
    expect(situacao(v({ is_active: false })).texto).toBe('Inativo');
  });
  it('dá nome à venda quando ninguém digita', () => {
    expect(vendaParaGravar(form({ canal: 'PNAE', numero: '15/2026' }), 'Prefeitura').dados.name).toBe('PNAE 15/2026 · Prefeitura');
    expect(vendaParaGravar(form({ forma: 'Cotação' }), 'Mercado').dados.name).toBe('Cotação · Mercado');
  });
});

describe('cobertura pela produção prevista', () => {
  const m = (mes: string, quantidade: number, unit = 'kg') => ({ product_type: 'alface', unit, mes, quantidade });
  it('desconta outras vendas e aponta os meses que faltam', () => {
    const [r] = cobertura([{ product_type: 'Alface', unit: 'KG', meses: [{ mes: 'a', quantity: 50 }, { mes: 'b', quantity: 50 }] }], [m('a', 40), m('a', 40), m('b', 60)], [m('b', 30)]);
    expect(r).toEqual({ pedido: 100, coberto: 80, faltas: [{ mes: 'b', falta: 20 }], semMeses: false });
  });
  it('não mistura unidades nem fica negativa', () => {
    const [r] = cobertura([{ product_type: 'Alface', unit: 'un', meses: [{ mes: 'a', quantity: 5 }] }], [m('a', 40)], [m('a', 90, 'un')]);
    expect(r.coberto).toBe(0);
  });
});

describe('chamada do Radar', () => {
  const c = { id: 'r', numero: '001/2026', orgao: 'Prefeitura X', cnpj_comprador: '11.222.333/0001-81', municipio: 'Sinop', uf: 'MT', prazo_final: '2026-05-10T10:00:00Z', objeto: 'Gêneros' };
  const itens = [{ produto: 'alface', unidade: 'quilo', volume_demanda: 100, volume_sugerido: 60, preco: 5 }, { produto: 'Alface', unidade: 'kg', volume_demanda: 20, volume_sugerido: 0, preco: 9 }, { produto: null, descricao: 'Arroz', unidade: 'kg', volume_demanda: 9, preco: 1 }];
  it('usa o cliente do cadastro, junta repetidos e deixa de fora o que não produz', () => {
    const { form: f, fora } = vendaDaChamada(c, itens, [{ id: 'k', nome: 'Outra grafia', documento: '11222333000181' }], [{ name: 'Alface', unit: 'kg' }]);
    expect(f).toMatchObject({ cliente_id: 'k', clienteNovo: null, chamada: '001/2026', canal: 'PNAE', etapa: 'demanda', prazo_resposta: '2026-05-10' });
    expect(f.itens.map((i) => [i.product_type, i.unit, i.quantidade, i.preco])).toEqual([['Alface', 'kg', '80', '6']]);
    expect(fora).toEqual(['Arroz']);
  });
  it('sem cadastro, propõe o cliente novo', () => {
    expect(vendaDaChamada(c, itens, [], []).form.clienteNovo).toEqual({ nome: 'Prefeitura X', documento: '11222333000181', municipio: 'Sinop', uf: 'MT' });
  });
});
