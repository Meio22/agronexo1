import { describe, expect, it } from 'vitest';
import type { Alocado, PlanoMes, Produtor } from './alocacao';
import { buscar, type Achado } from './busca';
import { porUnidade, resumoProdutores, resumoVendas } from './resumos';
import type { Venda } from './vendas';

const pl = (member_id: string, product_type: string, unit: string, month: number, q: number): PlanoMes => ({ member_id, product_type, unit, year: 2026, month, estimated_quantity: q });
const gente = [['a', 'Ana', 'active'], ['b', 'Bento', 'active'], ['c', 'Caio', 'inactive'], ['d', 'Davi', 'active']].map(([id, name, status]) => ({ id, name, status, registration_number: 1, caf_dap_number: null, caf_valid_until: null })) as unknown as Produtor[];

describe('resumo de produtores', () => {
  const r = resumoProdutores(
    [pl('a', 'Alface', 'kg', 1, 100), pl('a', 'ALFACE', 'quilo', 2, 50), pl('b', 'Alface', 'kg', 1, 10), pl('b', 'Ovos', 'dz', 1, 200), pl('c', 'Alface', 'kg', 1, 999)],
    [{ member_id: 'a', product_type: 'Alface', unit: 'kg', mes: '2026-01-01', quantidade: 130, preco: 5 } as Alocado], gente, [{ name: 'Alface', unit: 'kg', price_per_unit: 4 }, { name: 'Ovos', unit: 'dz', price_per_unit: null }]);
  it('não conta inativo e não deixa saldo negativo', () => {
    expect([r.ativos, r.comProducao, r.linhas.length]).toEqual([3, 2, 2]);
    const a = r.linhas.find((l) => l.unit === 'kg')!;
    expect([a.total, a.produtores, a.livre[0], a.livre[1]]).toEqual([160, 2, 0, 50]);
  });
  it('ordena por valor e avisa quando falta preço', () => {
    expect(r.maiores.map((m) => [m.nome, m.valor, m.semPreco])).toEqual([['Ana', 600, false], ['Bento', 40, true]]);
    expect(r.maiores[1].volumes).toEqual([{ unit: 'kg', q: 10 }, { unit: 'dz', q: 200 }]);
  });
  it('não soma unidades diferentes', () => expect(porUnidade([{ unit: 'dz', q: 9 }, { unit: 'KG', q: 1 }, { unit: 'quilo', q: 2 }])).toEqual([{ unit: 'kg', q: 3 }, { unit: 'dz', q: 9 }]));
});

describe('resumo de vendas', () => {
  const v = (id: string, etapa: string, o: Partial<Venda> = {}) => ({ id, name: id, etapa, canal: 'PNAE', type: 'PNAE', is_active: true, delivered_at: null, encerrada_em: null, total_value: null, ...o }) as Venda;
  const item = { product_type: 'Alface', unit: 'kg', value_per_unit: 5, contract_id: 'x' };
  const r = resumoVendas([v('x', 'contrato'), v('y', 'demanda', { total_value: 70 }), v('z', 'contrato', { is_active: false, canal: 'PAA' })],
    [{ contract_id: 'x', quantity: 100, used_quantity: 40, value_per_unit: 5 }],
    [{ data: '2026-03-10', quantidade: 40, item }, { data: '2026-04-01', quantidade: 100, item: { ...item, contract_id: 'z' } }, { data: '2025-04-01', quantidade: 9, item }], 2026);
  it('separa contrato ativo de negociação', () => expect([r.contratos, r.valorContratos, r.negociacao, r.valorNegociacao]).toEqual([[{ id: 'x', nome: 'x', canal: 'PNAE', valor: 500, entregue: 200 }], 500, 1, 70]));
  it('soma só as entregas do ano, inclusive de contrato encerrado', () => {
    expect([r.entregueNoAno, r.meses[2], r.meses[3]]).toEqual([700, 200, 500]);
    expect(r.canais).toEqual([{ canal: 'PAA', valor: 500 }, { canal: 'PNAE', valor: 200 }]);
    expect(r.produtos).toEqual([{ chave: 'alface|kg', nome: 'Alface', unit: 'kg', q: 140, valor: 700, canal: 'PAA' }]);
  });
});

describe('busca geral', () => {
  const l: Achado[] = [{ id: '1', grupo: 'Cooperados', titulo: 'Maria Célia', para: '/', extra: '123.456.789-09' }, { id: '2', grupo: 'Cooperados', titulo: 'Célia Rocha', para: '/' }, { id: '3', grupo: 'Páginas', titulo: 'Contratos', para: '/' }];
  const ids = (q: string) => buscar(l, q).flatMap((g) => g.itens.map((i) => i.id));
  it('ignora acento, aceita ordem trocada e CPF', () => expect([ids('celia'), ids('rocha célia'), ids('123.456'), ids('c'), ids('contr'), ids('xyz')]).toEqual([['2', '1'], ['2'], ['1'], [], ['3'], []]));
});
