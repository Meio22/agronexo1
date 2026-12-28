// Presentation-only grouping of the existing menu (prototype "Agronexo" sidebar sections).
export const NAV_GROUP_ORDER = ['Início', 'Produtores', 'Vendas', 'Compras', 'Inteligência de mercado', 'Cooperativa', 'Gerencial', 'Outros'] as const;

const GROUP_BY_PATH: Record<string, (typeof NAV_GROUP_ORDER)[number]> = {
  '/': 'Início',
  '/members': 'Produtores',
  '/production': 'Produtores',
  '/production-calendar': 'Produtores',
  '/production-planning': 'Produtores',
  '/resumo-produtores': 'Produtores',
  '/resumo-vendas': 'Vendas',
  '/vendas': 'Vendas',
  '/contracts': 'Vendas',
  '/logistics': 'Vendas',
  '/cashflow': 'Vendas',
  '/nfe': 'Vendas',
  '/marketplace': 'Vendas',
  '/compras-coletivas': 'Compras',
  '/pnae-cooperativa': 'Inteligência de mercado',
  '/mapa-oportunidades': 'Inteligência de mercado',
  '/documentos-cooperativa': 'Cooperativa',
  '/notifications': 'Cooperativa',
  '/app-cooperado': 'Gerencial',
  '/automacoes': 'Gerencial',
  '/settings': 'Gerencial',
};

export function groupNavItems<T extends { path: string }>(items: T[]) {
  return NAV_GROUP_ORDER.map((group) => ({
    group,
    items: items.filter((i) => (GROUP_BY_PATH[i.path] ?? 'Outros') === group),
  })).filter((g) => g.items.length > 0);
}

export function findNavItem<T extends { path: string }>(items: T[], pathname: string) {
  const match = items
    .filter((i) => (i.path === '/' ? pathname === '/' : pathname === i.path || pathname.startsWith(i.path + '/')))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return match ? { item: match, group: GROUP_BY_PATH[match.path] ?? 'Outros' } : null;
}
