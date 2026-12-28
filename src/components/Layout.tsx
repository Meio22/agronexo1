import React from 'react';
import { Sidebar, SidebarContent, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useUserProfile } from '@/hooks/useUserProfile';
import { usePageAccess } from '@/hooks/usePageAccess';
import { useAlertas } from '@/hooks/useAvisos';
import { urgentes } from '@/lib/alertas';
import { useOrganization } from '@/contexts/OrganizationContext';
import { OrganizationSwitcher } from '@/components/OrganizationSwitcher';
import { BuscaGeral } from '@/components/layout/BuscaGeral';
import { useTema } from '@/hooks/useTema';
import { WeatherWidget } from '@/components/WeatherWidget';
import { Users, Zap, BarChart3, ChartPie, Moon, Sun, Wheat, FileText, Truck, DollarSign, Store, Settings, LogOut, Shield, Activity, Package, Building2, Calendar, CalendarRange, BookOpen, MessageSquare, Landmark, ShoppingBag, FileCheck, ShoppingCart, Bell, Smartphone, Receipt, MapPinned, Radar } from 'lucide-react';


import { Link, useLocation } from 'react-router-dom';
import { BrandLogo } from '@/components/BrandLogo';
import { groupNavItems, findNavItem } from '@/components/layout/navGroups';
const Layout = ({
  children


}: {children: React.ReactNode;}) => {
  const {
    signOut
  } = useAuth();
  const {
    profile,
    isAdmin,
    isExternalUser
  } = useUserProfile();
  const { canAccess } = usePageAccess(profile);
  const { organizationRole, currentOrganization } = useOrganization();
  
  const location = useLocation();
  const { escuro, trocar } = useTema();

  // Menu items para usuários externos - apenas Marketplace
  const externalUserMenuItems = [{
    icon: Building2,
    label: 'Marketplace B2G',
    path: '/marketplace'
  }];

  // Menu items completo para usuários internos
  const internalMenuItems = [{
    icon: Activity,
    label: 'Dashboard',
    path: '/'
  }, {
    icon: Users,
    label: 'Membros',
    path: '/members'
  }, {
    icon: Wheat,
    label: 'Produção',
    path: '/production'
  }, {
    icon: Calendar,
    label: 'Calendário Produtivo',
    path: '/production-calendar'
  }, {
    icon: CalendarRange,
    label: 'Planejamento',
    path: '/production-planning'
  }, {
    icon: BarChart3,
    label: 'Resumo produtores',
    path: '/resumo-produtores'
  }, {
    icon: ChartPie,
    label: 'Resumo vendas',
    path: '/resumo-vendas'
  }, {

    icon: FileText,
    label: 'Contratos',
    path: '/contracts'
  }, {
    icon: Radar,
    label: 'Radar PNAE',
    path: '/pnae-cooperativa'
  }, {
    icon: MapPinned,
    label: 'Mapa de Oportunidades',
    path: '/mapa-oportunidades'
  }, {
    icon: Truck,
    label: 'Estoque e Logística',
    path: '/logistics'
  }, {
    icon: DollarSign,
    label: 'Financeiro',
    path: '/cashflow'
  }, {
    icon: ShoppingBag,
    label: 'Vendas',
    path: '/vendas'
  }, {
    icon: Receipt,
    label: 'NFe',
    path: '/nfe'
  }, {
    icon: ShoppingCart,
    label: 'Compras Coletivas',
    path: '/compras-coletivas'
  }, {
    icon: FileCheck,
    label: 'Documentos da Cooperativa',
    path: '/documentos-cooperativa'
  }, {
    icon: Smartphone,
    label: 'App do Cooperado',
    path: '/app-cooperado'
  }, {
    icon: Zap,
    label: 'Automações',
    path: '/automacoes'
  }, {
    icon: Bell,
    label: 'Notificações',
    path: '/notifications'
  }, {
    icon: Settings,
    label: 'Configurações',
    path: '/settings'
  }];

  const menuItems = isExternalUser() ? externalUserMenuItems : internalMenuItems.filter((item) => canAccess(item.path));
  const { alertas, documentos } = useAlertas(currentOrganization?.id, canAccess, !!profile && !isExternalUser() && (canAccess('/notifications') || canAccess('/documentos-cooperativa')));
  // Contadores do menu: alertas urgentes e documentos vencidos ou perto de vencer
  const contadores: Record<string, [number, string]> = { '/notifications': [urgentes(alertas), 'alertas urgentes'], '/documentos-cooperativa': [documentos, 'documentos vencidos ou perto de vencer'] };
  const current = findNavItem(menuItems, location.pathname);
  const initials = (profile?.name ?? '').split(' ').filter(Boolean).slice(0, 2).map((n) => n[0]).join('').toUpperCase();
  const handleSignOut = async () => {
    await signOut();
  };

  return <SidebarProvider>
      <div className="flex h-screen w-full">
        <Sidebar className="border-r">
          <SidebarContent className="p-4">
            <div className="space-y-4">
              <div className="px-3 py-2">
                <div className="mb-6 px-1 flex">
                  <BrandLogo variant="light" showTagline className="w-full max-w-[12.25rem] [&>span]:font-brand [&>span]:text-[0.71875rem] [&>span]:text-sidebar-foreground" />
                </div>
                <nav className="flex flex-col gap-3.5">
                  {groupNavItems(menuItems).map(({ group, items }) => <div key={group} className="space-y-0.5">
                      <p className="px-2.5 pb-1 text-[0.78125rem] font-bold text-band-muted">{group}</p>
                      {items.map((item) => <Link key={item.path} to={item.path} className={`flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[0.90625rem] text-sidebar-foreground transition-colors hover:bg-sidebar-accent ${location.pathname === item.path ? 'bg-sidebar-accent font-bold shadow-[inset_3px_0_0_hsl(var(--sidebar-primary))]' : ''}`}>
                          <item.icon className="h-[1.125rem] w-[1.125rem] shrink-0" />
                          {item.label}
                          {contadores[item.path]?.[0] > 0 && <span className="ml-auto min-w-5 rounded-full bg-warning px-1.5 text-center text-[0.71875rem] font-bold leading-5 text-band">{contadores[item.path][0]}<span className="sr-only"> {contadores[item.path][1]}</span></span>}
                        </Link>)}
                    </div>)}
                </nav>
              </div>
              
              <div className="mt-auto pt-4 border-t border-sidebar-border text-sidebar-foreground">
                <p className="px-3 pb-2 text-[0.78125rem] text-band-muted">Uma iniciativa do Instituto Meio</p>
                <div className="px-3 py-2">
                  <div className="flex items-center gap-3 px-3 py-2 text-sm">
                    <div className="flex-1">
                      <p className="font-medium">{profile?.name}</p>
                      <p className="text-xs text-band-muted">{profile?.role}</p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={handleSignOut} className="h-8 w-8 p-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground">
                      <LogOut className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </SidebarContent>
        </Sidebar>

        <div className="flex-1 overflow-auto bg-background">
          <header className="sticky top-0 z-20 bg-band text-band-foreground">
            <div className="flex min-h-16 items-center gap-3 px-4 py-1 md:px-8">
              <SidebarTrigger className="text-band-foreground hover:bg-band-2 hover:text-band-foreground" />
              <p className="hidden truncate text-[0.84375rem] text-band-muted sm:block">
                {current ? <>{current.group} / <b className="text-band-foreground">{current.item.label}</b></> : null}
              </p>
              <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-3">
                {!isExternalUser() && <BuscaGeral organizationId={currentOrganization?.id} paginas={menuItems} canAccess={canAccess} />}
                <Button variant="ghost" size="icon" aria-label={escuro ? 'Usar tema claro' : 'Usar tema escuro'} title={escuro ? 'Tema claro' : 'Tema escuro'} onClick={trocar} className="h-9 w-9 shrink-0 text-band-foreground hover:bg-band-2 hover:text-band-foreground">{escuro ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</Button>
                <WeatherWidget />
                <OrganizationSwitcher />
                <div className="grid h-[2.125rem] w-[2.125rem] shrink-0 place-items-center rounded-full bg-warning text-[0.8125rem] font-bold text-band" aria-label={profile?.name ?? undefined}>
                  {initials}
                </div>
              </div>
            </div>
          </header>
          <main className="app-main p-6 md:px-8">
            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>;
};
export default Layout;