import { expect, it } from 'vitest';
import { resumoHabilitacao, situacaoDocumento, situacaoItem, type Documento, type ItemHabilitacao } from './documentos';

const hoje = '2026-12-27';
const doc = (id: string, document_type: string, expiry_date: string | null, file_path: string | null = 'a.pdf') => ({ id, document_type, expiry_date, file_path }) as Documento;
const item = (p: Partial<ItemHabilitacao>) => ({ document_types: [], document_id: null, per_call: false, not_applicable: false, ...p }) as ItemHabilitacao;

it('classifica a validade no limite de cada prazo', () => {
  expect(situacaoDocumento(null, hoje).codigo).toBe('sem_vencimento');
  expect(situacaoDocumento('2026-12-26', hoje).texto).toBe('Vencido há 1 dia');
  expect(situacaoDocumento('2026-12-27', hoje).texto).toBe('Vence hoje');
  expect(situacaoDocumento('2027-02-10', hoje).codigo).toBe('vencendo');
  expect(situacaoDocumento('2027-02-11', hoje).texto).toBe('Válido até 11/02/2027');
});
it('exige todos os tipos do item e escolhe o documento mais recente', () => {
  const estatuto = item({ document_types: ['estatuto', 'ata_posse'] });
  expect(situacaoItem(estatuto, [doc('1', 'estatuto', null)], hoje)).toMatchObject({ pronto: false, falta: 'ata_posse' });
  expect(situacaoItem(estatuto, [doc('1', 'estatuto', null), doc('2', 'ata_posse', '2029-01-01')], hoje)).toMatchObject({ pronto: true, texto: 'Pronto' });
  const fgts = item({ document_types: ['certidao_fgts'] });
  expect(situacaoItem(fgts, [doc('v', 'certidao_fgts', '2026-01-01'), doc('n', 'certidao_fgts', '2027-06-01')], hoje).texto).toBe('Pronto');
  expect(situacaoItem(fgts, [doc('v', 'certidao_fgts', '2026-01-01')], hoje)).toMatchObject({ texto: 'Vencido', renovar: { id: 'v' } });
  expect(situacaoItem(fgts, [doc('v', 'certidao_fgts', '2027-06-01', null)], hoje)).toMatchObject({ texto: 'Sem arquivo anexado', pronto: false });
});
it('item próprio aponta para um documento, e o que não se aplica sai da conta', () => {
  const docs = [doc('x', 'outro', null)];
  const itens = [item({ document_id: 'x' }), item({ document_id: null }), item({ per_call: true }), item({ not_applicable: true })];
  expect(resumoHabilitacao(itens, docs, hoje)).toEqual({ total: 3, prontos: 2 });
});
