import React from 'react';
import { NavLink, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { LogOut, Home, FileText, PlusCircle, ClipboardList, Package, UtensilsCrossed, Sparkles, Bell } from 'lucide-react';
import { useAppOrg } from '@/contexts/AppOrgContext';
import { useClientPortal } from '@/contexts/ClientPortalContext';
import { cn } from '@/lib/utils';
import { useClientNotifications } from '@/hooks/useClientNotifications';
import AppVersionBadge from '@/components/AppVersionBadge';

const NAV = [
  { to: '', label: 'Início', short: 'Início', icon: Home, end: true },
  { to: 'contrato', label: 'Meu contrato', short: 'Contrato', icon: FileText },
  { to: 'solicitar', label: 'Solicitar entrega', short: 'Solicitar', icon: PlusCircle, cta: true },
  { to: 'estoque', label: 'Estoque', short: 'Estoque', icon: Package },
  { to: 'cardapio', label: 'Cardápio', short: 'Cardápio', icon: UtensilsCrossed },
  { to: 'assistente', label: 'Assistente', short: 'Assistente', icon: Sparkles },
  { to: 'pedidos', label: 'Meus pedidos', short: 'Pedidos', icon: ClipboardList, Package, UtensilsCrossed, Sparkles, Bell },
];

export default function ClientPortalLayout({ children }: { children: React.ReactNode }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const { org } = useAppOrg();
  const { userName, contract, signOut } = useClientPortal();
  const navigate = useNavigate();
  const { data: alerts } = useClientNotifications();
  const unread = alerts?.filter(a => !a.read_at).length || 0;
  const mobileNav = NAV.filter(n => ['', 'estoque', 'cardapio', 'assistente', 'pedidos'].includes(n.to));
  const base = `/${orgSlug}/cliente`;
  const orgName = org?.app_display_name || org?.name || 'Portal do Cliente';

  const handleSignOut = async () => {
    await signOut();
    navigate(`${base}/login`, { replace: true });
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="bg-band text-band-foreground sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {org?.logo_url ? (
              <img src={org.logo_url} alt={org.name} className="h-10 w-auto max-w-[120px] object-contain rounded-md bg-white p-1 flex-shrink-0" />
            ) : (
              <div className="h-10 w-10 rounded-lg bg-cta text-cta-foreground flex items-center justify-center font-bold flex-shrink-0">
                {org?.name?.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wide text-band-muted">App do Cliente</p>
              <p className="text-xs md:text-sm font-bold leading-tight line-clamp-3 max-w-[52vw] md:max-w-md" title={orgName}>{orgName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden md:block text-right min-w-0">
              <p className="text-sm font-bold truncate max-w-[200px]">{userName}</p>
              <p className="text-xs text-band-muted truncate max-w-[200px]">{contract?.name}</p>
            </div>
            <Button asChild variant="ghost" size="icon" className="relative text-band-foreground" aria-label={`Avisos: ${unread} não lidos`}><NavLink to={`${base}/avisos`}><Bell className="h-5 w-5" />{unread > 0 && <span className="absolute right-0 top-0 rounded-full bg-cta text-cta-foreground text-[10px] min-w-4 h-4 flex items-center justify-center">{unread > 99 ? '99+' : unread}</span>}</NavLink></Button>
            <Button variant="ghost" size="sm" aria-label="Sair" onClick={handleSignOut} className="text-band-foreground hover:bg-white/10 hover:text-band-foreground">
              <LogOut className="h-4 w-4 md:mr-1.5" /><span className="hidden md:inline">Sair</span>
            </Button>
          </div>
        </div>
      </header>

      <nav className="hidden md:block bg-card border-b">
        <div className="max-w-6xl mx-auto px-4 flex gap-1 overflow-x-auto">
          {NAV.map((n) => (
            <NavLink key={n.to} to={`${base}${n.to ? `/${n.to}` : ''}`} end={n.end}
              className={({ isActive }) => cn(
                'flex items-center gap-2 px-3 py-3 text-sm border-b-[3px] whitespace-nowrap transition-colors',
                isActive ? 'border-cta text-foreground font-bold' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}>
              <n.icon className="h-4 w-4" />{n.label}
            </NavLink>
          ))}
        </div>
      </nav>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-6 pb-28 md:pb-8">
        {children}
        <div className="pt-6 text-center"><AppVersionBadge /></div>
      </main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-band text-band-foreground border-t border-white/10 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {mobileNav.map((n) => (
            <NavLink key={n.to} to={`${base}${n.to ? `/${n.to}` : ''}`} end={n.end}
              className={({ isActive }) => cn('flex flex-col items-center gap-1 py-2.5 text-[11px]', isActive ? 'text-cta font-bold' : 'text-band-muted')}>
              {({ isActive }) => (
                <>
                  <span className={cn('flex h-8 w-12 items-center justify-center rounded-full', n.cta && 'bg-cta text-cta-foreground', !n.cta && isActive && 'bg-white/10')}>
                    <n.icon className="h-5 w-5" />
                  </span>
                  {n.short}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
