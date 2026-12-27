import { describe, expect, it } from 'vitest';
import { compraParaGravar, diasAte, economia, erroDaCompra, erroDaQuantidade, etapaDe, formDaCompra, menorTotal, prazoTexto, totalOrcamento, volumeDe } from './compras';

describe('orçamentos', () => {
  const a = { unit_price: 112, freight: 600 }, b = { unit_price: 108, freight: 1200 };
  it('compara pelo custo total com frete, não pelo preço', () => {
    expect(totalOrcamento(a, 100)).toBe(11800);
    expect(totalOrcamento(b, 100)).toBe(12000);
    expect(menorTotal([a, b], 100)).toBe(11800);
    // com mais volume o frete pesa menos e a ordem inverte
    expect(menorTotal([a, b], 340)).toBe(totalOrcamento(b, 340));
  });
  it('arredonda meio centavo como o banco', () => {
    expect(totalOrcamento({ unit_price: 1.005 as number, freight: 0 }, 1)).toBe(1.01);
    expect(totalOrcamento({ unit_price: 2.25, freight: 0.1 }, 0.1 + 0.2)).toBe(0.78);
  });
  it('soma adesões sem sujeira decimal', () => expect(volumeDe([{ quantity: 0.1 }, { quantity: 0.2 }])).toBe(0.3));
  it('economia só existe com preço de varejo', () => {
    expect(economia(128, 100, 11800)).toBe(1000);
    expect(economia(null, 100, 11800)).toBeNull();
  });
});

describe('compra', () => {
  const f = { ...formDaCompra(null, '2026-12-01'), name: 'Ração', ends_at: '2026-12-20' };
  it('valida e grava números com vírgula', () => {
    expect(erroDaCompra(f)).toBeNull();
    expect(erroDaCompra({ ...f, ends_at: '2026-11-30' })).toMatch(/antes do início/);
    expect(erroDaCompra({ ...f, min_quantity: '10', max_quantity: '5' })).toMatch(/maior que o máximo/);
    expect(erroDaCompra({ ...f, estimated_price: 'abc' })).toMatch(/Preço no varejo/);
    expect(compraParaGravar({ ...f, estimated_price: '1.128,50' }, '2026-12-01')).toMatchObject({ estimated_price: 1128.5, max_quantity: null });
  });
  it('respeita mínimo e máximo por cooperado', () => {
    const c = { min_quantity: 2, max_quantity: 15, unit: 'Ton' };
    expect(erroDaQuantidade(0, c)).toBe('Informe a quantidade.');
    expect(erroDaQuantidade(NaN, c)).toBe('Informe a quantidade.');
    expect(erroDaQuantidade(1, c)).toMatch(/mínimo/);
    expect(erroDaQuantidade(16, c)).toMatch(/máximo/);
    expect(erroDaQuantidade(15, c)).toBeNull();
  });
  it('conta o prazo em dias, incluindo o último', () => {
    expect(diasAte('2026-12-20', '2026-12-20')).toBe(0);
    expect(prazoTexto('2026-12-20', '2026-12-20')).toBe('Encerra hoje');
    expect(prazoTexto('2026-12-20', '2026-12-21')).toBe('Prazo encerrado');
  });
  it('encaixa as situações nas três etapas', () => expect(['rascunho', 'aberta', 'encerrada', 'cotando', 'fechada', 'cancelada'].map(etapaDe)).toEqual([null, 'adesao', 'orcamento', 'orcamento', 'definida', null]));
});
