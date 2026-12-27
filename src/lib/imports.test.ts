import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { parseDateBR, parseNumberBR, readSheet } from './spreadsheet';
import { PLAN_COLUMNS, buildLines, cellKey, changedCells, draftQuantity, groupLines, lineKey, reviewPlan } from './productionPlan';
import { MEMBER_COLUMNS, isValidCpf, reviewMembers } from './memberImport';

const xlsx = (rows: unknown[][]) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'A');
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
};

describe('leitura da planilha', () => {
  it('entende números brasileiros', () => {
    expect(['1.234,5', '1.234', '1.5', '0,5', '0.125', '12', '1,2,3', 'abc', '1.23,4'].map((v) => parseNumberBR(v)))
      .toEqual([1234.5, 1234, 1.5, 0.5, 0.125, 12, null, null, null]);
  });
  it('entende datas e recusa as impossíveis', () => {
    expect(['03/04/2027', '2027-04-03', '31/02/2027', '3/4/27', 46480].map((v) => parseDateBR(v)))
      .toEqual(['2027-04-03', '2027-04-03', null, null, '2027-04-03']);
    expect(parseDateBR(46479.9997)).toBe('2027-04-03');
  });
  it('acha o cabeçalho abaixo do título e informa colunas ignoradas', () => {
    const s = readSheet(xlsx([['Relatório'], ['Gerado em'], [], ['NOME', 'cpf ', 'Banco'], ['Ana', '-', 'X'], [null, null, null], ['Bia', 1, 'X']]), 'a.xlsx', MEMBER_COLUMNS);
    expect(s.ignored).toEqual(['Banco']);
    expect(s.rows).toEqual([{ line: 5, cells: { name: 'Ana', cpf: null } }, { line: 7, cells: { name: 'Bia', cpf: 1 } }]);
  });
  it('lê CSV do Excel brasileiro sem trocar vírgula, data ou acento', () => {
    const text = 'Matrícula;Nome;Validade da CAF;Área cultivada (ha)\r\n1;João;03/04/2027;1,5\r\n';
    const s = readSheet(Uint8Array.from(text, (c) => c.charCodeAt(0)), 'a.csv', MEMBER_COLUMNS);
    expect(s.rows[0].cells).toEqual({ registration_number: '1', name: 'João', caf_valid_until: '03/04/2027', cultivated_area: '1,5' });
  });
});

const people = [
  { id: 'a', name: 'Ana Souza', registration_number: 1, status: 'active' },
  { id: 'b', name: 'João Lima', registration_number: 2, status: 'active' },
  { id: 'c', name: 'Joao Lima', registration_number: 3, status: 'active' },
];
const planRows = [{ member_id: 'a', product_type: 'Alface', month: 1, estimated_quantity: 10, unit: 'kg' }];
const catalog = [{ name: 'Alface', unit: 'kg' }, { name: 'Cheiro Verde', unit: 'kg' }, { name: 'Cheiro Verde', unit: 'un' }];
const planOf = (...rows: unknown[][]) => reviewPlan(
  readSheet(xlsx([['Ano', 'Matrícula', 'Cooperado', 'Produto', 'Unidade', 'Jan', 'Fevereiro'], ...rows]), 'p.xlsx', PLAN_COLUMNS), 2026, planRows, people, catalog);

describe('previsão', () => {
  it('soma o rascunho e separa só as células mudadas', () => {
    const k = lineKey('a', 'Alface');
    const draft = { [cellKey(k, 2)]: '2,5', [cellKey(k, 1)]: '' };
    const lines = buildLines(planRows, [{ member_id: 'b', product_type: 'Alface', unit: 'un' }], draft, new Map(people.map((p) => [p.id, p])));
    expect(lines[0].months.slice(0, 3)).toEqual([0, 2.5, 0]);
    expect(changedCells(lines, draft).map((c) => [c.month, c.quantity])).toEqual([[1, 0], [2, 2.5]]);
    expect(groupLines(lines, 'product')).toHaveLength(2);
    expect(draftQuantity('-1')).toBeNull();
    expect(draftQuantity('x')).toBeNull();
  });
  it('confere novos, alterações e iguais', () => {
    const [up, same, novo] = [planOf([2026, 1, 'ana souza', 'ALFACE', 'KG', 12, null])[0], planOf([null, 1, null, 'alface', null, 10, null])[0], planOf([null, 2, null, 'cheiro verde', 'un', null, '1,5'])[0]];
    expect(up).toMatchObject({ kind: 'update', data: [{ member_id: 'a', product_type: 'Alface', month: 1, unit: 'kg', quantity: 12 }] });
    expect(same.kind).toBe('same');
    expect(novo).toMatchObject({ kind: 'new', data: [{ product_type: 'Cheiro Verde', month: 2, unit: 'un', quantity: 1.5 }] });
  });
  it('zero escrito zera o mês; TOTAL e linhas vazias são puladas', () => {
    const r = planOf([2026, null, 'TOTAL', 'Alface', 'kg', 99, 99], [2026, 1, 'Ana Souza', null, null, null, null], [2026, 1, 'Ana Souza', 'Alface', 'kg', 0, null]);
    expect(r).toHaveLength(1);
    expect(r[0].data).toMatchObject([{ month: 1, quantity: 0 }]);
  });
  it.each([
    [[2025, 1, null, 'Alface', null, 1], 'ano'],
    [[null, 9, null, 'Alface', null, 1], 'matrícula 9'],
    [[null, 1, 'João Lima', 'Alface', null, 1], 'é de Ana Souza'],
    [[null, null, 'joao lima', 'Alface', null, 1], 'Mais de um'],
    [[null, 1, null, 'Alface', 'un', 1], 'atual está em kg'],
    [[null, 1, null, 'Alface', null, 'dez'], 'inválida'],
    [[null, 1, null, null, null, 5], 'Falta o produto'],
  ])('recusa %j', (row, msg) => {
    const [r] = planOf(row);
    expect(r.kind).toBe('error');
    expect(r.notes[0]).toContain(msg);
  });
  it('recusa linha repetida', () => expect(planOf([null, 1, null, 'Alface', null, 5], [null, 1, null, 'ALFACE', null, 6])[1].notes[0]).toContain('linha 2'));
});

const CPF = '529.982.247-25', CPF2 = '111.444.777-35', CPF0 = '012.345.678-90';
const db = [
  { id: 'a', name: 'Ana Souza', cpf: CPF, registration_number: 1, whatsapp: '(65) 99999-0000', email: 'ana@exemplo.org', status: 'active', city: 'Cuiabá' },
  { id: 'b', name: 'Bruno', cpf: null, registration_number: 2, whatsapp: '1', email: null, status: 'active' },
] as never[];
const land = new Map([['a', { id: 'L', member_id: 'a', property_name: 'Sítio', possession_type: 'proprietario', cultivated_area: 3, area_unit: 'hectares' }]]);
const mem = (head: string[], ...rows: unknown[][]) => reviewMembers(readSheet(xlsx([head, ...rows]), 'm.xlsx', MEMBER_COLUMNS), db, land, [{ id: 'k', name: 'Boa Vista' }]);

describe('importação de membros', () => {
  it('valida CPF', () => { expect(['52998224725', '01234567890', '11111111111', '52998224724'].map(isValidCpf)).toEqual([true, true, false, false]); });
  it('mostra só o que muda e nunca apaga', () => {
    const [r] = mem(['Nome', 'CPF', 'WhatsApp', 'Cidade', 'Área cultivada', 'Posse', 'Comunidade', 'Validade da CAF'],
      ['Ana Souza', 52998224725, '65999990000', null, '3,5 ha', 'Assentado', 'boa vista', '01/02/2028']);
    expect(r.kind).toBe('update');
    expect(r.data).toEqual({ id: 'a', landId: 'L', member: { community_id: 'k', caf_valid_until: '2028-02-01' }, land: { possession_type: 'assentado', cultivated_area: 3.5 } });
  });
  it('reconhece planilha exportada como igual', () => {
    expect(mem(['Matrícula', 'Nome', 'CPF', 'Área cultivada', 'Posse'], [1, 'Ana Souza', CPF, '3 ha', 'Proprietário'])[0].kind).toBe('same');
  });
  it('cria novo e recupera o zero do CPF', () => {
    const [r] = mem(['Nome', 'CPF', 'WhatsApp'], ['Caio', 1234567890, 65999]);
    expect(r).toMatchObject({ kind: 'new', data: { id: null, member: { cpf: CPF0, whatsapp: '65999' } } });
  });
  it.each([
    [['Nome', 'CPF', 'WhatsApp'], ['Zé', '123', '1'], 'CPF inválido'],
    [['Nome', 'CPF'], ['Zé', CPF2], 'WhatsApp'],
    [['Nome', 'Matrícula'], ['Zé', 1], 'já é de Ana Souza'],
    [['Nome', 'Matrícula', 'CPF'], ['Ana Souza', 2, CPF], 'mas a matrícula 2 é de Bruno'],
    [['Nome', 'CPF', 'WhatsApp'], ['bruno', CPF2, '1'], 'Já existe um membro com este nome'],
    [['Nome', 'Matrícula', 'CPF'], ['Ana Souza', 1, CPF2], 'outro CPF'],
    [['Nome', 'CPF', 'Validade da CAF'], ['Ana Souza', CPF, '31/02/2027'], 'inválida'],
  ])('recusa %j %j', (head, row, msg) => {
    const [r] = mem(head, row);
    expect(r.kind).toBe('error');
    expect(r.notes[0]).toContain(msg);
  });
  it('recusa a mesma pessoa duas vezes no arquivo', () => {
    expect(mem(['Nome', 'CPF', 'Matrícula'], ['Ana Souza', CPF, null], ['Ana Souza', null, 1])[1].notes[0]).toContain('linha 2');
  });
});
