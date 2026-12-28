import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Building2, Users, BarChart3, LogOut, ShieldCheck, Gauge, Video, Layers, Wallet, FileSignature } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSystemManagerAuth } from '@/contexts/SystemManagerAuthContext';

const nav = [
  { to: '/gestor/monitoramento', label: 'Monitoramento', icon: BarChart3 },
  { to: '/gestor/cooperativas', label: 'Organizações', icon: Building2 },
  { to: '/gestor/uso-apis', label: 'Uso das APIs', icon: Gauge, Video },
  { to: '/gestor/treinamentos', label: 'Treinamentos', icon: Video },
  { to: '/gestor/usuarios-master', label: 'Usuários Master', icon: Users },
  { to: '/gestor/gestores', label: 'Gestores', icon: ShieldCheck },
  { to: '/gestor/planos', label: 'Planos', icon: Layers },
  { to: '/gestor/financeiro', label: 'Financeiro', icon: Wallet },
  { to: '/gestor/contratos', label: 'Contratos', icon: FileSignature },
];

const GestorLayout = ({ children }: { children: React.ReactNode }) => {
  const { signOut, user } = useSystemManagerAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate('/gestor/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex bg-muted/30">
      <aside className="w-64 bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex flex-col">
        <div className="p-4 border-b border-sidebar-border">
          <div className="flex items-center gap-2">
                        <div>
              <div className="font-bold text-sm">Agronexo</div>
              <div className="text-[10px] uppercase tracking-wider text-sidebar-primary flex items-center gap-1">
                <ShieldCheck className="h-3 w-3" /> Gestor do Sistema
              </div>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {nav.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              className={({ isActive }) =>
                `flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors ${
                  isActive ? 'bg-sidebar-accent font-bold shadow-[inset_3px_0_0_hsl(var(--sidebar-primary))]' : 'hover:bg-sidebar-accent'
                }`
              }
            >
              <i.icon className="h-4 w-4" />
              {i.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-sidebar-border space-y-2">
          <div className="text-xs text-band-muted truncate">{user?.email}</div>
          <Button variant="band" size="sm" className="w-full" onClick={handleLogout}>
            <LogOut className="h-4 w-4 mr-2" /> Sair
          </Button>
        </div>
      </aside>
      <main className="flex-1 overflow-auto">
        <div className="p-6 max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
};

export default GestorLayout;
