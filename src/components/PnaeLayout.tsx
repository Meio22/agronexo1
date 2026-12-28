import React from 'react';
import { Button } from '@/components/ui/button';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';
import {
  LayoutDashboard, CheckSquare, FileText, ShoppingBag, Package,
  ClipboardList, LogOut, Building2, Send, ScrollText, Calendar, Scale, Menu,
  Shield, Users, FileSignature, Target, GraduationCap, MapPin, Truck
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { useState } from 'react';
import { BrandLogo } from '@/components/BrandLogo';

const PnaeLayout = ({ children }: { children: React.ReactNode }) => {
  const { pnaeUser, pnaeSignOut, isPrefeitura, isEntidadeGestora, isOrgaoRecebedor } = usePnaeAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const entidadeGestoraMenu = [
    { icon: LayoutDashboard, label: 'Dashboard', path: '/pnae' },
    { icon: Users, label: 'Prefeituras', path: '/pnae/prefeituras' },
    { icon: CheckSquare, label: 'Homologação', path: '/pnae/homologacao' },
    { icon: Target, label: 'Metas de Compra', path: '/pnae/metas' },
    { icon: FileSignature, label: 'Termos de Compromisso', path: '/pnae/termos-compromisso' },
    { icon: FileText, label: 'Editais', path: '/pnae/editais' },
    { icon: ShoppingBag, label: 'Marketplace', path: '/pnae/marketplace' },
    { icon: Package, label: 'Configurações', path: '/pnae/configuracoes' },
  ];

  const prefeituraMenu = [
    { icon: LayoutDashboard, label: 'Dashboard', path: '/pnae' },
    { icon: MapPin, label: 'Geo', path: '/pnae/geo' },
    { icon: Building2, label: 'Cooperativas', path: '/pnae/cooperativas' },
    { icon: GraduationCap, label: 'Meta PNAE', path: '/pnae/matriculas' },
    { icon: Scale, label: 'Tomada de Preço', path: '/pnae/tomada-preco' },
    { icon: FileText, label: 'Editais', path: '/pnae/editais' },
    { icon: ScrollText, label: 'Propostas', path: '/pnae/propostas' },
    { icon: ClipboardList, label: 'Contratos', path: '/pnae/contratos' },
    { icon: MapPin, label: 'Pontos de Entrega', path: '/pnae/pontos-entrega' },
    { icon: Send, label: 'Execução Contratual', path: '/pnae/execucao' },
    { icon: ShoppingBag, label: 'Catálogo de Produtos', path: '/pnae/marketplace' },
    { icon: Calendar, label: 'Calendário Produtivo', path: '/pnae/calendario-produtivo' },
    { icon: Users, label: 'Usuários', path: '/pnae/usuarios' },
    { icon: Package, label: 'Configurações', path: '/pnae/configuracoes' },
  ];

  const cooperativaMenu = [
    { icon: Building2, label: 'Meu Cadastro', path: '/pnae/onboarding' },
    { icon: Package, label: 'Lista de Produtos', path: '/pnae/lista-produtos' },
    { icon: FileText, label: 'Editais Abertos', path: '/pnae/editais' },
    { icon: Send, label: 'Minhas Propostas', path: '/pnae/propostas' },
    { icon: ClipboardList, label: 'Contratos', path: '/pnae/contratos' },
    { icon: Scale, label: 'Tomada de Preço', path: '/pnae/tomada-preco' },
    { icon: Package, label: 'Meu Estoque', path: '/pnae/estoque' },
  ];

  const orgaoRecebedorMenu = [
    { icon: Truck, label: 'Entregas', path: '/pnae/execucao' },
  ];

  const menuItems = isOrgaoRecebedor()
    ? orgaoRecebedorMenu
    : isEntidadeGestora()
    ? entidadeGestoraMenu
    : isPrefeitura()
    ? prefeituraMenu
    : cooperativaMenu;

  const roleLabel = isOrgaoRecebedor()
    ? 'Órgão Recebedor'
    : isEntidadeGestora()
    ? 'Entidade Gestora'
    : isPrefeitura()
    ? 'Prefeitura'
    : 'Cooperativa';

  const SidebarNav = ({ onNavigate }: { onNavigate?: () => void }) => (
    <div className="flex flex-col h-full bg-sidebar text-sidebar-foreground">
      <div className="p-4">
        <BrandLogo variant="light" className="w-40 mb-5" />
        <div className="flex items-center gap-2 mb-6">
          {isEntidadeGestora() ? (
            <Shield className="h-6 w-6 text-sidebar-primary" />
          ) : (
            <Building2 className="h-6 w-6 text-sidebar-primary" />
          )}
          <div>
            <h2 className="text-sm font-bold">Hub PNAE</h2>
            <p className="text-xs text-sidebar-foreground/70">{roleLabel}</p>
          </div>
        </div>
        <nav className="space-y-1">
          {menuItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              onClick={onNavigate}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-all hover:bg-sidebar-accent ${
                location.pathname === item.path
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium shadow-[inset_3px_0_0_hsl(var(--sidebar-primary))]'
                  : 'text-sidebar-foreground/80 hover:text-sidebar-accent-foreground'
              }`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="mt-auto p-4 border-t border-sidebar-border">
        <p className="px-2 pb-2 text-[0.78125rem] text-band-muted">Uma iniciativa do Instituto Meio</p>
        <Button
          variant="ghost"
          size="sm"
          onClick={pnaeSignOut}
          className="w-full justify-start gap-2 text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <LogOut className="h-4 w-4" />
          Sair
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full bg-background">
      <aside className="hidden md:flex w-64 flex-col border-r border-sidebar-border bg-sidebar shrink-0">
        <SidebarNav />
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="shrink-0 bg-band text-band-foreground">
          <div className="flex h-14 items-center justify-between px-4">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden text-band-foreground hover:bg-band-2 hover:text-band-foreground">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 border-sidebar-border bg-sidebar p-0">
                <SidebarNav onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>
            <div className="hidden md:block" />
            <div className="text-sm text-band-muted">
              {pnaeUser?.organization_name || pnaeUser?.nome}
            </div>
          </div>
        </header>
        <main className="app-main flex-1 overflow-auto bg-background p-6 md:px-8">{children}</main>
      </div>
    </div>
  );
};

export default PnaeLayout;
