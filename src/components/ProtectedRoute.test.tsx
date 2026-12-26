import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import Logistics from '@/pages/Logistics';

const db = vi.hoisted(() => ({
  profile: null as any,
  permissions: [] as { page_route: string; can_access: boolean }[],
  permError: null as any,
  user: { id: 'u1', email: 'a@b.c' },
}));

vi.mock('@/integrations/supabase/client', () => {
  const from = (table: string) => {
    const result = () =>
      table === 'profiles' ? { data: db.profile, error: null }
        : table === 'user_permissions' ? { data: db.permError ? null : db.permissions, error: db.permError }
          : { data: null, error: null };
    const q: any = { then: (ok: any, no: any) => Promise.resolve(result()).then(ok, no) };
    for (const m of ['select', 'eq', 'upsert', 'insert', 'maybeSingle', 'single', 'order']) q[m] = () => q;
    return q;
  };
  return { supabase: { from } };
});
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: db.user, loading: false, signOut: vi.fn() }) }));
vi.mock('@/contexts/OrganizationContext', () => ({ useOrganization: () => ({ organizationRole: 'user' }) }));
vi.mock('@/components/OrganizationSwitcher', () => ({ OrganizationSwitcher: () => null }));
vi.mock('@/components/WeatherWidget', () => ({ WeatherWidget: () => null }));
vi.mock('@/pages/Stock', () => ({ default: () => <p>conteúdo estoque</p> }));
vi.mock('@/pages/DistributionCenters', () => ({ default: () => <p>conteúdo centros</p> }));
vi.mock('@/pages/DeliveryPoints', () => ({ default: () => null }));
vi.mock('@/pages/DeliveryRoutes', () => ({ default: () => null }));
vi.mock('@/pages/Drivers', () => ({ default: () => null }));
vi.mock('@/pages/Vehicles', () => ({ default: () => null }));
vi.mock('@/pages/DeliveryRoutesOut', () => ({ default: () => null }));
vi.mock('@/components/logistics/ClientRequestsTab', () => ({ default: () => null }));

const open = (path: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } })}>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<ProtectedRoute><p>página inicial</p></ProtectedRoute>} />
        <Route path="/members" element={<ProtectedRoute><p>página membros</p></ProtectedRoute>} />
        <Route path="/cashflow" element={<ProtectedRoute><p>página financeiro</p></ProtectedRoute>} />
        <Route path="/logistics" element={<ProtectedRoute><Logistics /></ProtectedRoute>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const deny = (...r: string[]) => { db.permissions = r.map((page_route) => ({ page_route, can_access: false })); };

beforeEach(() => {
  cleanup();
  db.profile = { user_id: 'u1', name: 'Ana', role: 'user', is_active: true };
  db.permissions = [];
  db.permError = null;
});

describe('ProtectedRoute', () => {
  it('sem restrição, abre a página', async () => {
    open('/cashflow');
    expect(await screen.findByText('página financeiro')).toBeInTheDocument();
  });
  it('bloqueia pelo endereço e some do menu', async () => {
    deny('/cashflow');
    open('/cashflow');
    expect(await screen.findByText('Você não tem acesso a esta página')).toBeInTheDocument();
    expect(screen.queryByText('página financeiro')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Financeiro' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Membros' })).toBeInTheDocument();
  });
  it('administrador ignora bloqueios', async () => {
    db.profile.role = 'admin';
    deny('/cashflow');
    open('/cashflow');
    expect(await screen.findByText('página financeiro')).toBeInTheDocument();
  });
  it('Dashboard bloqueado leva à primeira página liberada', async () => {
    deny('/');
    open('/');
    expect(await screen.findByText('página membros')).toBeInTheDocument();
  });
  it('se a consulta falhar, não abre a página', async () => {
    db.permError = { message: 'falha' };
    open('/cashflow');
    expect(await screen.findByText('Não foi possível verificar seu acesso')).toBeInTheDocument();
    expect(screen.queryByText('página financeiro')).toBeNull();
  });
  it('usuário desativado não entra', async () => {
    db.profile.is_active = false;
    open('/cashflow');
    expect(await screen.findByText('Usuário desativado')).toBeInTheDocument();
  });
  it('Estoque bloqueado some das abas de Logística', async () => {
    deny('/stock');
    open('/logistics');
    expect(await screen.findByText('conteúdo centros')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('tab', { name: 'Estoque' })).toBeNull());
    expect(screen.queryByText('conteúdo estoque')).toBeNull();
  });
});
