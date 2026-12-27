import { describe, expect, it } from 'vitest';
import { acimaDoLimite, alocacaoParaGravar, coberturaItem, disponivel, entregasDoMes, erroDaAlocacao, impedimento, repartir, saldoDoAno, saldoLivre, sugerir, type Alocado, type ItemVenda, type Produtor } from './alocacao';

const F = '2027-02-01', M = '2027-03-01', HOJE = '2027-02-10';
const prod = (id: string, o: Partial<Produtor> = {}): Produtor => ({ id, name: id.toUpperCase(), registration_number: 1, status: 'active', caf_dap_number: `CAF-${id}`, caf_valid_until: '2028-01-01', ...o });
const ps = new Map([prod('a'), prod('b'), prod('c', { caf_valid_until: '2027-02-09' }), prod('d', { status: 'inactive' })].map((p) => [p.id, p]));
const item: ItemVenda = { id: 'i', product_type: 'Alface', unit: 'kg', preco: 5, meses: { [F]: 100, [M]: 10 } };
const plano = (m: string, month: number, q: number) => ({ member_id: m, product_type: 'ALFACE', unit: 'quilo', year: 2027, month, estimated_quantity: q });
const aloc = (o: Partial<Alocado>): Alocado => ({ venda_id: 'v2', venda: 'V2', cliente_id: 'p', canal: 'PNAE', item_id: 'x', product_type: 'alface', unit: 'kg', preco: 5, member_id: 'a', mes: F, quantidade: 1, ...o });

describe('repartir', () => {
  it('proporcional, soma exata e ninguém passa do disponível', () => {
    expect(repartir(100, [{ id: 'a', livre: 90 }, { id: 'b', livre: 60 }])).toEqual({ a: 60, b: 40 });
    for (let n = 0; n < 300; n++) {
      const cs = Array.from({ length: 1 + (n % 7) }, (_, i) => ({ id: `p${i}`, livre: Math.round(((n * 37 + i * 91) % 500) * 10) / 10 }));
      const pedido = n % 2 ? (n * 13) % 700 : Math.round(((n * 17) % 700) * 1.37 * 100) / 100;
      const r = repartir(pedido, cs), soma = Object.values(r).reduce((a, b) => a + b, 0);
      for (const c of cs) expect(r[c.id] ?? 0).toBeLessThanOrEqual(c.livre + 1e-9);
      expect(soma).toBeLessThanOrEqual(pedido + 1e-9);
      const cabe = cs.reduce((s, c) => s + (Number.isInteger(pedido) ? Math.floor(c.livre) : c.livre), 0);
      expect(soma).toBeCloseTo(Math.min(pedido, cabe), 5);
    }
  });
});

describe('saldo e sugestão', () => {
  const livre = saldoLivre([plano('a', 2, 90), plano('b', 2, 60), plano('a', 3, 4)], [aloc({ quantidade: 30 })]);
  it('desconta outras vendas e outros itens iguais', () => {
    const i2 = { ...item, id: 'j' };
    expect(disponivel(livre, {}, [item], item, 'a', F)).toBe(60);
    expect(disponivel(livre, { j: { a: { [F]: '10' } } }, [item, i2], item, 'a', F)).toBe(50);
    expect(disponivel(livre, {}, [item], item, 'z', F)).toBe(0);
  });
  it('sugere e passa na conferência', () => {
    const r = sugerir({}, [item], item, ['a', 'b'], livre);
    expect(r.i).toEqual({ a: { [F]: '50', [M]: '4' }, b: { [F]: '50' } });
    expect(coberturaItem(r, item)).toBeCloseTo(104 / 110);
    expect(erroDaAlocacao(r, {}, [item], livre, ps, 'PNAE', HOJE)).toBeNull();
    expect(alocacaoParaGravar({ i: { ...r.i, d: { [F]: '0' } } }, [item])).toHaveLength(2);
    expect(alocacaoParaGravar({ i: { d: {} } }, [{ ...item, meses: {} }])).toEqual([{ contract_product_id: 'i', member_id: 'd', meses: {} }]);
  });
  it('recusa saldo, soma e texto inválido; manter ou reduzir pode', () => {
    const e = (r: object, antes = {}) => erroDaAlocacao({ i: r } as never, { i: antes } as never, [item], livre, ps, 'PNAE', HOJE);
    expect(e({ a: { [F]: '61' } })).toContain('só tem 60 kg livres');
    expect(e({ a: { [F]: '61' } }, { a: { [F]: '70' } })).toBeNull();
    expect(e({ a: { [F]: '60' }, b: { [F]: '41' } })).toContain('somam 101');
    expect(e({ a: { [F]: 'x' } })).toContain('inválida');
    expect(e({ c: { [F]: '1' } })).toContain('CAF pendente');
    expect(e({ c: { [F]: '1' } }, { c: { [F]: '1' } })).toBeNull();
  });
});

it('CAF só trava PNAE e PAA', () => {
  expect(impedimento(ps.get('c')!, 'PAA', HOJE)).toContain('CAF');
  expect(impedimento(ps.get('c')!, 'Privado', HOJE)).toBeNull();
  expect(impedimento(prod('e', { caf_valid_until: null }), 'PNAE', HOJE)).toBeNull();
  expect(impedimento(ps.get('d')!, 'Privado', HOJE)).toBe('Inativo');
});

it('limite do PNAE soma a mesma CAF, por ano e comprador', () => {
  const m = new Map([prod('a', { caf_dap_number: 'F1' }), prod('b', { caf_dap_number: 'f1 ' })].map((p) => [p.id, p]));
  const caro = { ...item, preco: 300 }, r = { i: { a: { [F]: '60' }, b: { [F]: '40' } } }, v = { id: 'v', cliente_id: 'p', canal: 'PNAE' };
  expect(acimaDoLimite(r, [caro], v, [], m)).toEqual([]);
  const outra = (o: Partial<Alocado>) => [aloc({ quantidade: 1000, preco: 11, ...o })];
  expect(acimaDoLimite(r, [caro], v, outra({}), m)).toMatchObject([{ total: 41000, nomes: ['A', 'B'], ano: 2027 }]);
  expect(acimaDoLimite(r, [caro], v, outra({ cliente_id: 'outro' }), m)).toEqual([]);
  expect(acimaDoLimite(r, [caro], v, outra({ mes: '2026-12-01' }), m)).toEqual([]);
  expect(acimaDoLimite(r, [caro], { ...v, canal: 'Privado' }, outra({}), m)).toEqual([]);
});

it('saldo do ano junta por produto e produtor', () => {
  const [l] = saldoDoAno([plano('a', 2, 90), plano('b', 2, 60)], [aloc({ quantidade: 30 })], new Map([['a', 'Ana'], ['b', 'Bia']]));
  expect([l.previsto[1], l.comprometido[1], l.unit, l.produtores.map((p) => p.nome)]).toEqual([150, 30, 'kg', ['Ana', 'Bia']]);
});

it('entregas do mês', () => {
  const p = { venda_id: 'v', venda: 'V', cliente: 'C', item_id: 'i', product_type: 'Alface', unit: 'kg', quantidade: 10 }, nomes = new Map([['a', 'Ana']]);
  const s = (mes: string, alocado: number, entregue: number, nome: string | null = 'ANA') => entregasDoMes(mes, HOJE, [p], [aloc({ item_id: 'i', mes, quantidade: alocado })], entregue ? [{ item_id: 'i', member_id: null, nome, quantidade: entregue }] : [], nomes)[0];
  expect(s(F, 10, 0).situacao.texto).toBe('Programada');
  expect(s(F, 8, 0).situacao.texto).toBe('Falta indicar 2 kg');
  expect(s(M, 10, 0).situacao.texto).toBe('Prevista');
  expect(s('2027-01-01', 10, 4)).toMatchObject({ entregue: 4, situacao: { texto: 'Entregue em parte' }, produtores: [{ entregue: 4 }] });
  expect(s(F, 10, 10).situacao.texto).toBe('Entregue');
  expect(s(F, 10, 10, 'Outro').produtores[0].entregue).toBe(0);
});
