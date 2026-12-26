import React from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useClientPortal } from '@/contexts/ClientPortalContext';
import { Card, CardContent } from '@/components/ui/card';

export default function ProtectedClientRoute({ children }: { children: React.ReactNode }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const { loading, error, contract } = useClientPortal();

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Carregando...</div>;
  }

  if (error === 'unauthenticated') {
    return <Navigate to={`/${orgSlug}/cliente/login`} replace />;
  }

  if (!contract) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="max-w-md">
          <CardContent className="p-6 text-center space-y-2">
            <h1 className="text-lg font-semibold">Acesso não disponível</h1>
            <p className="text-sm text-muted-foreground">
              {error === 'expired'
                ? 'Contrato fora de vigência. O acesso fica disponível somente durante o período do contrato. Entre em contato com a cooperativa.'
                : error === 'wrong_org'
                ? 'Seu contrato pertence a outra cooperativa. Verifique o endereço de acesso informado pela cooperativa.'
                : 'Sua conta não está vinculada a nenhum contrato ativo. Entre em contato com a cooperativa.'}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
