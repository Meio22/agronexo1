/** Funcionalidades que um plano pode incluir, com os nomes e os grupos do menu da cooperativa. O plano guarda os nomes. */
export const GRUPOS_RECURSOS: { grupo: string; itens: string[] }[] = [
  { grupo: 'Produtores', itens: ['Membros', 'Produção', 'Calendário Produtivo', 'Planejamento', 'Resumo produtores'] },
  { grupo: 'Vendas', itens: ['Vendas', 'Contratos', 'Resumo vendas', 'WhatsApp', 'Prospecção via IA', 'Estoque e Logística', 'Financeiro', 'NFe'] },
  { grupo: 'Compras', itens: ['Compras Coletivas'] },
  { grupo: 'Inteligência de mercado', itens: ['Radar PNAE', 'Mapa de Oportunidades'] },
  { grupo: 'Cooperativa e gestão', itens: ['Documentos da Cooperativa', 'App do Cooperado', 'Automações'] },
];
export const RECURSOS = GRUPOS_RECURSOS.flatMap((g) => g.itens);

/** Nomes digitados à mão antes da lista existir; continuam no plano até alguém desmarcar. */
export const recursosAvulsos = (salvos: string[]) => [...new Set(salvos)].filter((r) => !RECURSOS.includes(r));

export const temTodos = (marcados: string[]) => RECURSOS.every((r) => marcados.includes(r));

/** Marca ou desmarca mantendo a ordem do menu, com os avulsos no fim. */
export function alternarRecursos(marcados: string[], itens: string[], marcar: boolean): string[] {
  const s = new Set(marcados);
  itens.forEach((i) => (marcar ? s.add(i) : s.delete(i)));
  return [...RECURSOS.filter((r) => s.has(r)), ...recursosAvulsos([...s])];
}
