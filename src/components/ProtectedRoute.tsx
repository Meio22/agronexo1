
import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useUserProfile } from '@/hooks/useUserProfile';
import Layout from '@/components/Layout';
import { usePageAccess } from '@/hooks/usePageAccess';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';

const ExternalClientRedirect = () => {
  const [target, setTarget] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const { data: slug } = await supabase.rpc('get_my_client_org_slug' as never);
      // Cliente continua conectado e vai direto para o App do Cliente
      if (slug) {
        setTarget(`/${slug}/cliente`);
      } else {
        await supabase.auth.signOut();
        setTarget('/auth');
      }
    })();
  }, []);
  if (!target) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Redirecionando para o App do Cliente...</div>;
  }
  return <Navigate to={target} replace />;
};

const Notice = ({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) => (
  <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
    <h1 className="text-2xl font-bold">{title}</h1>
    <p className="text-muted-foreground">{text}</p>
    {action}
  </div>
);

interface ProtectedRouteProps {
  children: React.ReactNode;
}

const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const { user, loading, signOut } = useAuth();
  const { profile, isExternalUser, loading: profileLoading } = useUserProfile();
  const access = usePageAccess(profile);
  const location = useLocation();

  console.log('ProtectedRoute - loading:', loading, 'user:', user?.email || 'no user', 'path:', location.pathname);

  if (loading || profileLoading || (user && access.loading)) {
    console.log('ProtectedRoute: Auth loading...');
    return (
      <div className="min-h-screen bg-background flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    console.log('No user found, redirecting to auth from:', location.pathname);
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  // Acesso de cliente nunca abre o app da cooperativa: vai para o App do Cliente
  if (isExternalUser()) {
    return <ExternalClientRedirect />;
  }

  // Na dúvida não abre: sem perfil ou sem a lista de permissões, pede para tentar de novo
  if (!profile || access.failed) {
    return (
      <Notice
        title="Não foi possível verificar seu acesso"
        text="Confira sua internet e tente de novo."
        action={<div className="flex gap-2">
          <Button onClick={() => (profile ? access.retry() : window.location.reload())}>Tentar de novo</Button>
          <Button variant="outline" onClick={() => signOut()}>Sair</Button>
        </div>}
      />
    );
  }

  if (!profile.is_active) {
    return (
      <Notice
        title="Usuário desativado"
        text="Seu acesso foi desativado. Fale com o administrador da cooperativa."
        action={<Button onClick={() => signOut()}>Sair</Button>}
      />
    );
  }

  if (!access.canAccess(location.pathname)) {
    const first = access.firstAllowed();
    // Todo login cai no Dashboard: quem não pode abri-lo vai para a primeira página liberada
    if (location.pathname === '/' && first) return <Navigate to={first} replace />;
    return (
      <Layout>
        <Notice
          title="Você não tem acesso a esta página"
          text="Se precisar dela, peça a liberação ao administrador da cooperativa."
        />
      </Layout>
    );
  }

  return <Layout>{children}</Layout>;
};

export default ProtectedRoute;
