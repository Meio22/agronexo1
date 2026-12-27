import { describe, expect, it } from 'vitest';
import { avisoPrompt, contratoPrompt, limparContrato, limparOportunidades, num, semCpf } from '../../supabase/functions/ia/prompts';
import { funcaoDoCaminho, funcaoLigada } from './appFuncoes';
import { proxima, situacaoExecucao, type Execucao } from './automacoes';
import { casarProduto, conferirItem, nomeProduto, vendaDaLeitura } from './leitura';
import { cotacaoDaOportunidade, linhaSobra, sobraDosMeses, type Oportunidade } from './oportunidades';

const produtos = [{ name: 'Alface', unit: 'un' }, { name: 'Alface', unit: 'kg' }, { name: 'Banana prata', unit: 'kg' }, { name: 'Banana comprida', unit: 'kg' }, { name: 'Macaxeira', unit: 'kg' }];

describe('o que vai e volta da IA', () => {
  it('tira CPF, mas mantém CNPJ e valores', () => {
    expect(semCpf('CPF 123.456.789-09 e 12345678909; CNPJ 12.345.678/0001-95; 12345678000195; R$ 1.234,50')).toBe('CPF [CPF] e [CPF]; CNPJ 12.345.678/0001-95; 12345678000195; R$ 1.234,50');
  });
  it('entende números em português e com ponto decimal', () => {
    expect([num('1.234,50'), num('1.500'), num(12.5), num('R$ 7,90'), num('7.90'), num('-'), num(-3), num(null)]).toEqual([1234.5, 1500, 12.5, 7.9, 7.9, 0, 0, 0]);
  });
  it('descarta datas impossíveis e itens sem nome', () => {
    const r = limparContrato({ data_assinatura: '2026-02-31', entrega_inicio: '2026-03-01', entrega_fim: '01/02/2026', itens: [{ produto: 'Alface', quantidade: '10' }, { quantidade: 3 }] });
    expect([r.assinado_em, r.inicio, r.fim, r.itens.length, r.itens[0].quantidade]).toEqual(['', '2026-03-01', '', 1, 10]);
    expect(limparContrato(null).itens).toEqual([]);
  });
  it('só aceita produtos da lista nas oportunidades', () => {
    const r = limparOportunidades({ oportunidades: [{ titulo: 'A', canal: 'pnae', prioridade: 'Media', produtos: ['ALFACE', 'Uva'] }, { canal: 'x' }] }, ['Alface']);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ canal: 'PNAE', prioridade: 'média', produtos: ['Alface'] });
  });
  it('os pedidos levam o texto', () => {
    expect(contratoPrompt('abc', 'Cotação')).toContain('pedido de preço');
    expect(contratoPrompt('abc', 'Contrato')).toMatch(/JSON[\s\S]*abc$/);
    expect(avisoPrompt('T', 'Reunião às 9h')).toContain('Reunião às 9h');
  });
});

describe('leitura do contrato', () => {
  it('encontra o produto do cadastro e fica quieto na dúvida', () => {
    expect(casarProduto('ALFACE', 'UND', produtos)?.unit).toBe('un');
    expect(casarProduto('Alface crespa', 'kg', produtos)).toEqual({ name: 'Alface', unit: 'kg' });
    expect(casarProduto('Macacheira', 'quilo', produtos)?.name).toBe('Macaxeira');
    expect(casarProduto('Banana', 'kg', produtos)).toBeNull();
    expect(casarProduto('Alface', 'mc', produtos)).toBeNull();
    expect(casarProduto('Cenoura', 'kg', produtos)).toBeNull();
  });
  it('confere a conta da linha', () => {
    const l = { produto: 'x', unidade: 'kg', quantidade: 100, preco: 5, total: 600 };
    expect(conferirItem(100, 5, l)).toEqual({ confere: false, usar: 120 });
    expect(conferirItem(120, 5, l).confere).toBe(true);
    expect(conferirItem(100, 7, l)).toEqual({ confere: false, usar: null });
    expect(conferirItem(100, 5, { ...l, total: 0 }).confere).toBe(true);
  });
  const base = limparContrato({ programa: 'PNAE', contratante: 'Prefeitura de Maceió', cnpj_contratante: '11.222.333/0001-81', numero: '12/2026', data_assinatura: '2026-02-01', entrega_inicio: '2026-02-10', entrega_fim: '2026-12-10', valor_total: 600, itens: [{ produto: 'ALFACE', unidade: 'kg', quantidade: 100, preco_unitario: 5, valor_total: 500 }, { produto: 'Cenoura', unidade: 'KG', quantidade: 10, preco_unitario: 4, valor_total: 40 }] });
  it('preenche a venda, com cliente do cadastro ou novo', () => {
    const { form, conferencia } = vendaDaLeitura(base, 'Contrato', [{ id: 'c1', nome: 'Outro nome', documento: '11222333000181' }], produtos, false);
    expect(form).toMatchObject({ canal: 'PNAE', ferias: true, etapa: 'contrato', cliente_id: 'c1', clienteNovo: null, valor: '600', end_date: '2026-12-10' });
    expect(form.itens.map((i) => i.product_type)).toEqual(['Alface', '']);
    expect(conferencia.itens[form.itens[1].chave].produto).toBe('Cenoura');
    expect(vendaDaLeitura(base, 'Contrato', [], produtos, false).form.clienteNovo?.nome).toBe('Prefeitura de Maceió');
    expect(vendaDaLeitura(base, 'Cotação', [], produtos, false).form).toMatchObject({ etapa: 'demanda', assinado_em: '' });
    expect(nomeProduto('  CENOURA  RALADA ')).toBe('Cenoura ralada');
  });
});

describe('oportunidades', () => {
  const plano = [{ member_id: 'm', product_type: 'Alface', unit: 'kg', year: 2026, month: 12, estimated_quantity: 100 }, { member_id: 'm', product_type: 'Alface', unit: 'kg', year: 2027, month: 1, estimated_quantity: 50 }];
  it('soma a sobra passando a virada do ano', () => {
    const s = sobraDosMeses(plano, [], '2026-12-27', 3);
    expect(s).toHaveLength(1);
    expect(s[0].meses.map((m) => m.q)).toEqual([100, 50]);
    expect(linhaSobra(s[0])).toMatch(/^Alface \(kg\): .*\/26 100, .*\/27 50$/);
    const f = cotacaoDaOportunidade({ titulo: 'T', canal: 'Varejo', produtos: ['Alface'] } as Oportunidade, s);
    expect(f).toMatchObject({ forma: 'Cotação', canal: 'Privado', ferias: false });
    expect(f.itens[0].product_type).toBe('Alface');
  });
});

describe('automações e funções do app', () => {
  it('calcula a próxima verificação no horário de Brasília', () => {
    const d = new Date('2026-12-28T11:30:00Z'); // segunda, 8h30
    expect(proxima('vespera', d)).toBe('hoje, 17h');
    expect(proxima('compra', d)).toBe('amanhã, 8h');
    expect(proxima('producao', d)).toBe('28/01/2027, 8h');
    expect(proxima('caf', d)).toBe('01/01/2027, 9h');
    expect(proxima('resumo', d)).toBe('04/01/2027, 7h');
  });
  it('mostra execução travada como interrompida', () => {
    const r = { status: 'executando', created_at: '2026-01-01T10:00:00Z', error: null } as Execucao;
    expect(situacaoExecucao(r, Date.parse('2026-01-01T10:01:00Z')).texto).toBe('Enviando');
    expect(situacaoExecucao(r, Date.parse('2026-01-01T10:11:00Z')).texto).toBe('Interrompida');
  });
  it('só esconde o que foi desligado', () => {
    expect([funcaoLigada(null, 'compras'), funcaoLigada({ compras: false }, 'compras'), funcaoLigada({ compras: true }, 'compras')]).toEqual([true, false, true]);
    expect(['/coop/app', '/coop/app/producoes/nova', '/coop/app/cota-parte'].map(funcaoDoCaminho)).toEqual(['', 'producoes', 'cota-parte']);
  });
});
