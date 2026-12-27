import { expect, it } from 'vitest';
import { montarAlertas, urgentes, type DadosAlertas } from './alertas';
import { alcance, erroDoAviso, avisoVazio, linkWhatsApp, nomeGrupo, taxaLeitura } from './avisos';

const vazio: DadosAlertas = { documentos: [], caf: [], vendas: [], entregas: 0, compras: [], radar: [], sem_producao: 0, cota: { cooperados: 0, valor: 0 } };

it('não cria alerta sem motivo e põe os urgentes primeiro', () => {
  expect(montarAlertas(vazio, '2026-12-27')).toEqual([]);
  const a = montarAlertas({ ...vazio, entregas: 2, caf: ['Ana'], documentos: [{ id: '1', nome: 'FGTS', validade: '2026-12-26', dias: -1 }, { id: '2', nome: 'CND', validade: '2027-01-10', dias: 14 }] }, '2026-12-27');
  expect(a.map((x) => x.tone)).toEqual(['bad', 'warn', 'warn', 'neutral']);
  expect(urgentes(a)).toBe(1);
  expect(a[0].ir?.para).toBe('/documentos-cooperativa?renovar=1');
  expect(a[3].titulo).toBe('2 cooperados entregam em dezembro');
  expect(a.every((x) => x.ir || x.avisar)).toBe(true);
});
it('a compra pede a ação da etapa em que está', () => {
  const c = { id: 'c', nome: 'Ração', fim: '2026-12-20', adesoes: 1, orcamentos: 0 };
  const t = (status: string, dias: number) => montarAlertas({ ...vazio, compras: [{ ...c, status, dias }] }, '2026-12-27')[0].titulo;
  expect(t('aberta', 3)).toBe('Ração: adesão encerra em 3 dias');
  expect(t('aberta', -7)).toBe('Ração: o prazo para aderir acabou');
  expect(t('cotando', -7)).toBe('Ração: falta escolher o fornecedor');
});
it('mostra quem recebe por cada canal e barra envio que não chega a ninguém', () => {
  const l = [{ id: '1', nome: 'A', app: true, whatsapp: '55' }, { id: '2', nome: 'B', app: false, whatsapp: '56' }, { id: '3', nome: 'C', app: false, whatsapp: null }];
  expect(alcance(l, { app: true, whatsapp: false })).toEqual({ app: 1, whatsapp: 0, fora: 2 });
  expect(alcance(l, { app: true, whatsapp: true })).toEqual({ app: 1, whatsapp: 2, fora: 1 });
  const a = avisoVazio({ titulo: 'Reunião', texto: 'Sábado às 9h na sede' });
  expect(erroDoAviso(a, l)).toBeNull();
  expect(erroDoAviso(a, [l[1]])).toMatch(/Ninguém deste grupo/);
  expect(erroDoAviso({ ...a, tipo: 'product' }, l)).toMatch(/Escolha qual grupo/);
  expect(nomeGrupo({ ...a, tipo: 'product', valor: 'maca' }, { product: [{ id: 'maca', nome: 'Maçã' }] })).toBe('Quem produz Maçã');
  expect(linkWhatsApp('55', 'Oi & tchau', 'a')).toBe('https://wa.me/55?text=*Oi%20%26%20tchau*%0A%0Aa');
  expect(taxaLeitura([])).toBeNull();
  expect(taxaLeitura([{ app: 3, lidos: 1 }, { app: 1, lidos: 1 }])).toBe(50);
});
