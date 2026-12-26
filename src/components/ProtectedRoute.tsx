
import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useUserProfile } from '@/hooks/useUserProfile';
import Layout from '@/components/Layout';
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

interface ProtectedRouteProps {
  children: React.ReactNode;
}

const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const { user, loading } = useAuth();
  const { isExternalUser, loading: profileLoading } = useUserProfile();
  const location = useLocation();

  console.log('ProtectedRoute - loading:', loading, 'user:', user?.email || 'no user', 'path:', location.pathname);

  if (loading || profileLoading) {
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

  console.log('User authenticated, rendering protected content');
  return <Layout>{children}</Layout>;
};

export default ProtectedRoute;
