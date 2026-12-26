import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { usePnaeAuth } from '@/contexts/PnaeAuthContext';
import PnaeLayout from '@/components/PnaeLayout';

interface ProtectedPnaeRouteProps {
  children: React.ReactNode;
}

const ProtectedPnaeRoute = ({ children }: ProtectedPnaeRouteProps) => {
  const { pnaeUser, loading, isOrgaoRecebedor } = usePnaeAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!pnaeUser) {
    return <Navigate to="/pnae/auth" state={{ from: location }} replace />;
  }

  // Órgão Recebedor can only access /pnae/execucao
  if (isOrgaoRecebedor() && location.pathname !== '/pnae/execucao') {
    return <Navigate to="/pnae/execucao" replace />;
  }

  return <PnaeLayout>{children}</PnaeLayout>;
};

export default ProtectedPnaeRoute;
