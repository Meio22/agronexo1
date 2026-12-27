import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, Sprout, FileText, CalendarRange, User, IdCard, LogOut, FolderOpen, ShoppingCart, Bell, Wallet, PiggyBank, UserCog } from 'lucide-react';
import { useMemberAppAuth } from '@/contexts/MemberAppAuthContext';
import { useAppOrg } from '@/contexts/AppOrgContext';
import { useAppPath } from '@/hooks/useAppPath';
import { Button } from '@/components/ui/button';
import { funcaoDoCaminho, funcaoLigada } from '@/lib/appFuncoes';
import NotificationBell from '@/components/app/NotificationBell';
import InstallPWAButton from '@/components/app/InstallPWAButton';
import AppVersionBadge from '@/components/AppVersionBadge';

export default function MemberAppLayout({ children, title }: { children: React.ReactNode; title?: string }) {
  const { member, signOut } = useMemberAppAuth();
  const { org } = useAppOrg();
  const appPath = useAppPath();
  const location = useLocation();
  const navigate = useNavigate();


  const navItems = [
    { to: appPath(''), label: 'Início', icon: Home, exact: true },
    { to: appPath('/producoes'), label: 'Produções', icon: Sprout },
    { to: appPath('/contratos'), label: 'Contratos', icon: FileText },
    { to: appPath('/planejamento'), label: 'Planejar', icon: CalendarRange },
    { to: appPath('/perfil'), label: 'Perfil', icon: User },
  ].filter((i) => funcaoLigada(org?.app_features, funcaoDoCaminho(i.to)));

  const isActive = (to: string, exact?: boolean) =>
    exact ? location.pathname === to : location.pathname === to || location.pathname.startsWith(to + '/');

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Top bar */}
      <header className="sticky top-0 z-40 bg-primary text-primary-foreground shadow-sm">
        <div className="max-w-xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {org?.logo_url ? (
                <img
                  src={org.logo_url}
                  alt={org.name}
                  className="h-12 w-auto max-w-[150px] object-contain rounded-lg bg-white p-1.5 shadow-sm flex-shrink-0"
                />
              ) : (
                <div className="h-11 w-11 rounded-xl bg-primary-foreground/20 flex items-center justify-center font-bold text-lg flex-shrink-0">
                  {org?.name?.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="font-bold text-sm truncate leading-tight">
                  {org?.app_display_name || org?.name || 'Cooperativa'}
                </div>
                <div className="text-xs opacity-80 truncate flex items-center gap-1.5 mt-0.5">
                  <span className="w-5 h-5 rounded-full bg-primary-foreground/20 flex items-center justify-center text-[10px] font-semibold">
                    {member?.name?.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="truncate">{member?.name}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <NotificationBell />
              <InstallPWAButton variant="icon" />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => { signOut(); navigate(appPath('/login')); }}
                className="text-primary-foreground hover:bg-primary-foreground/10"
              >
                <LogOut className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </div>
        {title && (
          <div className="max-w-xl mx-auto px-4 pb-3 text-lg font-semibold">{title}</div>
        )}
      </header>

      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-4 pb-24">
        {children}
        <div className="pt-6 text-center">
          <AppVersionBadge />
        </div>
      </main>

      {/* Bottom nav */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-card border-t shadow-lg">
        <div className="max-w-xl mx-auto grid auto-cols-fr grid-flow-col">
          {navItems.map(({ to, label, icon: Icon, exact }) => {
            const active = isActive(to, exact);
            return (
              <Link key={to} to={to} className={`flex flex-col items-center justify-center py-2.5 text-xs gap-1 transition-colors ${active ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}>
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : ''}`} />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export function AppMoreLinks() {
  const { org } = useAppOrg();
  const ligada = (id: string) => funcaoLigada(org?.app_features, id);
  const appPath = useAppPath();
  return (
    <div className="grid gap-3">
      {ligada('cadastro') && <Link to={appPath('/cadastro')} className="flex items-center gap-3 p-4 bg-card rounded-xl border hover:shadow-md transition-shadow">
        <UserCog className="h-6 w-6 text-primary" />
        <div>
          <div className="font-medium">Meu Cadastro</div>
          <div className="text-xs text-muted-foreground">Complete e atualize seus dados</div>
        </div>
      </Link>}
      {ligada('carteirinha') && <Link to={appPath('/carteirinha')} className="flex items-center gap-3 p-4 bg-card rounded-xl border hover:shadow-md transition-shadow">
        <IdCard className="h-6 w-6 text-primary" />
        <div>
          <div className="font-medium">Carteirinha Virtual</div>
          <div className="text-xs text-muted-foreground">Sua identificação como cooperado</div>
        </div>
      </Link>}
      {ligada('documentos') && <Link to={appPath('/documentos')} className="flex items-center gap-3 p-4 bg-card rounded-xl border hover:shadow-md transition-shadow">
        <FolderOpen className="h-6 w-6 text-primary" />
        <div>
          <div className="font-medium">Meus Documentos</div>
          <div className="text-xs text-muted-foreground">Visualizar e baixar arquivos</div>
        </div>
      </Link>}
      {ligada('compras') && <Link to={appPath('/compras')} className="flex items-center gap-3 p-4 bg-card rounded-xl border hover:shadow-md transition-shadow">
        <ShoppingCart className="h-6 w-6 text-primary" />
        <div>
          <div className="font-medium">Compras Coletivas</div>
          <div className="text-xs text-muted-foreground">Aderir a campanhas de compra em grupo</div>
        </div>
      </Link>}
      {ligada('fluxo-caixa') && <Link to={appPath('/fluxo-caixa')} className="flex items-center gap-3 p-4 bg-card rounded-xl border hover:shadow-md transition-shadow">
        <PiggyBank className="h-6 w-6 text-primary" />
        <div>
          <div className="font-medium">Meu Fluxo de Caixa</div>
          <div className="text-xs text-muted-foreground">Registre entradas, saídas e veja seu lucro</div>
        </div>
      </Link>}
      {ligada('cota-parte') && <Link to={appPath('/cota-parte')} className="flex items-center gap-3 p-4 bg-card rounded-xl border hover:shadow-md transition-shadow">
        <Wallet className="h-6 w-6 text-primary" />
        <div>
          <div className="font-medium">Cota Parte</div>
          <div className="text-xs text-muted-foreground">Acompanhe o valor total e as parcelas pagas</div>
        </div>
      </Link>}

    </div>
  );
}
