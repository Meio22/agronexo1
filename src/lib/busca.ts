import { normalizeProductName as norm } from '@/utils/productKey';

export interface Achado { id: string; grupo: string; titulo: string; detalhe?: string; para: string; extra?: string }
export const GRUPOS_BUSCA = ['Páginas', 'Cooperados', 'Produtos', 'Contratos', 'Clientes', 'Compras coletivas', 'Documentos'];

/** Todas as palavras precisam aparecer. Quem começa com o texto vem antes. Até 6 por grupo. */
export function buscar(itens: Achado[], texto: string): { grupo: string; itens: Achado[] }[] {
  const q = norm(texto), palavras = q.split(' ').filter(Boolean), so = q.replace(/[.\-/\s]/g, '');
  if (q.length < 2) return [];
  const notas = itens.flatMap((x) => {
    const t = norm(x.titulo), tudo = `${t} ${norm(x.detalhe)}`, numero = /^\d{2,}$/.test(so) && (x.extra ?? '').replace(/\D/g, '').startsWith(so);
    return numero || palavras.every((p) => tudo.includes(p)) ? [{ x, n: numero || t.startsWith(q) ? 0 : t.includes(q) ? 1 : 2 }] : [];
  });
  return GRUPOS_BUSCA.map((grupo) => ({ grupo, itens: notas.filter((r) => r.x.grupo === grupo).sort((a, b) => a.n - b.n || a.x.titulo.localeCompare(b.x.titulo, 'pt-BR')).slice(0, 6).map((r) => r.x) })).filter((g) => g.itens.length);
}
