import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { CLIENTE_COLUMNS, conferirClientes, dadosParaGravar, erroDoForm, formVazio, linhasParaExportar, procurarRepetidos, type Cliente } from './clienteImport';
import { unificarClientes, type PedidoCliente } from './clientes';
import { formatarDocumento, tipoDocumento } from './documento';
import { readSheet, type Cell } from './spreadsheet';

const cli = (o: Partial<Cliente>): Cliente => ({
  id: 'x', organization_id: 'o', nome: 'X', documento_tipo: 'cpf', created_at: '', updated_at: '', agencia: null, bairro: null, banco: null, cep: null, codigo_municipio: null,
  complemento: null, conta: null, documento: null, email: null, ie: null, indicador_ie: null, logradouro: null, municipio: null, numero: null, observacoes: null, responsavel: null, telefone: null, tipo: null, uf: null, ...o,
});
const ped = (o: Partial<PedidoCliente>): PedidoCliente => ({ id: 'p', origem: 'whatsapp', cliente_nome: 'Bia', cliente_telefone: '556588887777', total: 10, status: 'novo', created_at: '2026-01-01', ...o });
const ler = (rows: Cell[][]) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'A');
  return readSheet(new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })), 'a.xlsx', [...CLIENTE_COLUMNS]);
};
const base = [
  cli({ id: 'a', nome: 'Prefeitura de Sinop', documento: '11222333000181', documento_tipo: 'cnpj', telefone: '(65) 98888-7777', municipio: 'Sinop', uf: 'MT', codigo_municipio: '5107909' }),
  cli({ id: 'b', nome: 'Mercado Bom' }),
];

describe('CPF e CNPJ', () => {
  it('aceita os válidos, com ou sem pontuação', () => {
    expect(['529.982.247-25', '11.222.333/0001-81', '11222333000181'].map(tipoDocumento)).toEqual(['cpf', 'cnpj', 'cnpj']);
  });
  it('aceita o CNPJ com letras (exemplo oficial da Receita)', () => {
    expect(tipoDocumento('12.abc.345/01de-35')).toBe('cnpj');
    expect(tipoDocumento('12.ABC.345/01DE-36')).toBeNull();
    expect(formatarDocumento('12ABC34501DE35')).toBe('12.ABC.345/01DE-35');
  });
  it('recusa errados, repetidos e incompletos', () => {
    expect(['529.982.247-26', '11.222.333/0001-82', '11111111111', '00000000000000', '123', ''].map(tipoDocumento)).toEqual(Array(6).fill(null));
  });
});

describe('cadastro de cliente', () => {
  it('confere os campos', () => {
    expect(erroDoForm({ ...formVazio(), nome: 'Ana' })).toBeNull();
    expect(erroDoForm({ ...formVazio(), nome: ' ' })).toMatch(/nome/);
    expect(erroDoForm({ ...formVazio(), nome: 'Ana', documento: '11.222.333/0001-82' })).toMatch(/inválido/);
    expect(erroDoForm({ ...formVazio(), nome: 'Ana', email: 'ana@' })).toMatch(/E-mail/);
  });
  it('grava o documento sem pontuação e solta o código do município quando ele muda', () => {
    const f = { ...formVazio(), nome: ' Ana  Lima ', documento: '11.222.333/0001-81', municipio: 'Sinop', uf: 'mt' };
    expect(dadosParaGravar(f, base[0])).toMatchObject({ nome: 'Ana Lima', documento: '11222333000181', documento_tipo: 'cnpj', uf: 'MT', email: null });
    expect(dadosParaGravar(f, base[0])).not.toHaveProperty('codigo_municipio');
    expect(dadosParaGravar({ ...f, municipio: 'Sorriso' }, base[0]).codigo_municipio).toBeNull();
  });
  it('bloqueia documento repetido e avisa nome, telefone e pedidos', () => {
    const p = (o: object, id: string | null = null) => procurarRepetidos({ nome: 'Novo', documento: '', telefone: '', ...o }, id, base, [ped({})]);
    expect(p({ documento: '11.222.333/0001-81' }).bloqueio).toMatch(/Prefeitura de Sinop/);
    expect(p({ documento: '11.222.333/0001-81' }, 'a')).toEqual({ bloqueio: null, avisos: [] });
    expect(p({ nome: 'mercado  BOM' }).avisos).toHaveLength(1);
    expect(p({ telefone: '65 8888-7777' }).avisos[0]).toMatch(/Prefeitura de Sinop/);
    expect(p({ nome: 'Bia', telefone: '65 90000-0000' }).avisos[0]).toMatch(/WhatsApp/);
    expect(p({}).avisos).toEqual([]);
  });
  it('liga pedidos do WhatsApp sem o nono dígito ao cadastro', () => {
    const r = unificarClientes(base, [ped({})]);
    expect(r).toHaveLength(2);
    expect(r.find((c) => c.cadastro?.id === 'a')?.totalPedidos).toBe(1);
  });
});

describe('importação de clientes', () => {
  it('reconhece por documento ou nome e não apaga com célula vazia', () => {
    const r = conferirClientes(ler([['Razão Social', 'CNPJ', 'Tipo', 'Banco', 'Município'], ['Prefeitura de Sinop', 11222333000181, 'prefeitura', '', 'Sorriso'], ['MERCADO BOM', '', 'Quitanda', 'Caixa', ''], ['Nova', '529.982.247-25', 'Outro', '', '']]), base, []);
    expect(r.map((x) => [x.kind, x.data?.id])).toEqual([['update', 'a'], ['update', 'b'], ['new', null]]);
    expect(r[0].data!.dados).toEqual({ tipo: 'Prefeitura', municipio: 'Sorriso', codigo_municipio: null });
    expect(r[1].data!.dados).toEqual({ nome: 'MERCADO BOM', banco: 'Caixa' });
    expect(r[1].notes[0]).toMatch(/Quitanda/);
    expect(r[2].data!.dados).toEqual({ nome: 'Nova', documento: '52998224725', documento_tipo: 'cpf', tipo: 'Outro' });
  });
  it('recusa documento inválido, repetidos e linha sem nome', () => {
    const r = conferirClientes(ler([['Nome', 'CPF ou CNPJ', 'E-mail'], ['A1', '11.222.333/0001-82', ''], ['Novo', '529.982.247-25', ''], ['Outro', '529.982.247-25', ''], ['', '', 'a@b.co'], ['A2', '', 'ruim']]), base, []);
    expect(r.map((x) => x.kind)).toEqual(['error', 'new', 'error', 'error', 'error']);
    expect(r[2].notes[0]).toMatch(/linha 3/);
  });
  it('não troca o documento de quem tem o mesmo nome', () => {
    const [r] = conferirClientes(ler([['Nome', 'CNPJ'], ['Prefeitura de Sinop', '12.ABC.345/01DE-35']]), base, []);
    expect(r.kind).toBe('new');
    expect(r.notes[0]).toMatch(/documento diferente/);
  });
  it('recupera os zeros que o Excel tira do CPF e do CNPJ', () => {
    const r = conferirClientes(ler([['Nome', 'CPF ou CNPJ'], ['Zero', 1234567890], ['CNPJ', 1234567000195], ['Banco', 191]]), [], []);
    expect(r.map((x) => x.data?.dados.documento)).toEqual(['01234567890', '01234567000195', undefined]);
  });
  it('exportar e importar de volta não muda nada', () => {
    const cheio = cli({ id: 'c', nome: 'Cheio', documento: '12ABC34501DE35', documento_tipo: 'cnpj', tipo: 'Conab', agencia: '0012', conta: '00123-4', numero: '10', uf: 'MT', cep: '78550-000', telefone: '65999990000' });
    expect(conferirClientes(ler(linhasParaExportar([...base, cheio])), [...base, cheio], []).map((x) => x.kind)).toEqual(['same', 'same', 'same']);
  });
});
