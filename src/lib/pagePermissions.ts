// Páginas controladas em Configurações > Usuários > Permissões.
// Sem registro salvo, o acesso é liberado (regra que o sistema já usava).
export interface PermissionPage {
  route: string;
  name: string;
  /** Página que contém esta. Bloquear a principal bloqueia também as internas. */
  parent?: string;
}

export interface PagePermission {
  page_route: string;
  can_access: boolean;
}

// A ordem também define para onde vai quem não pode abrir o Dashboard.
export const AVAILABLE_PAGES: PermissionPage[] = [
  { route: '/', name: 'Dashboard' },
  { route: '/members', name: 'Membros' },
  { route: '/production', name: 'Produção' },
  { route: '/production-calendar', name: 'Calendário Produtivo' },
  { route: '/production-planning', name: 'Planejamento' },
  { route: '/contracts', name: 'Contratos' },
  { route: '/vendas', name: 'Vendas' },
  { route: '/resumo-produtores', name: 'Resumo produtores' },
  { route: '/resumo-vendas', name: 'Resumo vendas' },
  { route: '/logistics', name: 'Estoque e Logística' },
  { route: '/stock', name: 'Estoque', parent: '/logistics' },
  { route: '/delivery-points', name: 'Pontos de Entrega', parent: '/logistics' },
  { route: '/delivery-routes', name: 'Rotas de Coleta', parent: '/logistics' },
  { route: '/drivers', name: 'Motoristas', parent: '/logistics' },
  { route: '/vehicles', name: 'Veículos', parent: '/logistics' },
  { route: '/delivery-routes-out', name: 'Rotas de Entrega', parent: '/logistics' },
  { route: '/cashflow', name: 'Financeiro' },
  { route: '/nfe', name: 'NFe' },
  { route: '/marketplace', name: 'Marketplace' },
  { route: '/compras-coletivas', name: 'Compras Coletivas' },
  { route: '/pnae-cooperativa', name: 'Radar PNAE' },
  { route: '/mapa-oportunidades', name: 'Mapa de Oportunidades' },
  { route: '/documentos-cooperativa', name: 'Documentos da Cooperativa' },
  { route: '/notifications', name: 'Notificações' },
  { route: '/automacoes', name: 'Automações' },
  { route: '/stores', name: 'Lojas' },
  { route: '/app-cooperado', name: 'App do Cooperado' },
  { route: '/monitoring', name: 'Monitoramento' },
  { route: '/settings', name: 'Configurações' },
];

// Endereços que pertencem a outra página da lista.
const ALIASES: Record<string, string> = { '/pnae-registration': '/pnae-cooperativa' };

/** Acha a página da lista que controla um endereço (ex.: /contracts/123 -> /contracts). */
export function findPermissionPage(pathname: string): PermissionPage | undefined {
  // O roteador ignora maiúsculas e barra final; aqui precisa ser igual, senão /Members passaria.
  const clean = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const path = ALIASES[clean] ?? clean;
  return AVAILABLE_PAGES
    .filter((p) => path === p.route || (p.route !== '/' && path.startsWith(`${p.route}/`)))
    .sort((a, b) => b.route.length - a.route.length)[0];
}

export function canAccessPath(permissions: PagePermission[], pathname: string): boolean {
  const page = findPermissionPage(pathname);
  if (!page) return true;
  const allowed = (route: string) => permissions.find((p) => p.page_route === route)?.can_access ?? true;
  return allowed(page.route) && (!page.parent || allowed(page.parent));
}

/** Primeira página liberada, usada quando o Dashboard está bloqueado. */
export function firstAllowedPath(permissions: PagePermission[]): string | null {
  return AVAILABLE_PAGES.find((p) => !p.parent && canAccessPath(permissions, p.route))?.route ?? null;
}
