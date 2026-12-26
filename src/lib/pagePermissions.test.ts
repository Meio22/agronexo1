import { describe, expect, it } from 'vitest';
import { AVAILABLE_PAGES, canAccessPath, findPermissionPage, firstAllowedPath } from './pagePermissions';

const deny = (...routes: string[]) => routes.map((page_route) => ({ page_route, can_access: false }));

describe('pagePermissions', () => {
  it('libera quando não há registro salvo', () => {
    for (const p of AVAILABLE_PAGES) expect(canAccessPath([], p.route)).toBe(true);
  });
  it('bloqueia a página, as subpáginas e variações do endereço', () => {
    const d = deny('/contracts', '/production', '/pnae-cooperativa');
    for (const path of ['/contracts', '/contracts/123', '/Contracts/', '/production/reconciliacao', '/pnae-registration'])
      expect(canAccessPath(d, path)).toBe(false);
  });
  it('não confunde rotas com o mesmo começo', () => {
    expect(canAccessPath(deny('/production'), '/production-calendar')).toBe(true);
    expect(canAccessPath(deny('/delivery-routes'), '/delivery-routes-out')).toBe(true);
    expect(canAccessPath(deny('/'), '/members')).toBe(true);
  });
  it('bloquear Estoque e Logística bloqueia as partes internas, não o contrário', () => {
    expect(canAccessPath(deny('/logistics'), '/stock')).toBe(false);
    expect(canAccessPath(deny('/stock'), '/logistics')).toBe(true);
  });
  it('acha a primeira página liberada', () => {
    expect(firstAllowedPath(deny('/', '/members'))).toBe('/production');
    expect(firstAllowedPath(deny(...AVAILABLE_PAGES.map((p) => p.route)))).toBeNull();
  });
  it('conhece todos os itens do menu', async () => {
    const src = (await import('@/components/Layout.tsx?raw')).default as string;
    const paths = [...src.matchAll(/path: '([^']+)'/g)].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(10);
    for (const p of paths) expect(findPermissionPage(p)?.route).toBe(p);
  });
});
