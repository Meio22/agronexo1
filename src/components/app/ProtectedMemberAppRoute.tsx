import { Navigate, useLocation, useParams } from 'react-router-dom';
import { useAppOrg } from '@/contexts/AppOrgContext';
import { funcaoDoCaminho, funcaoLigada } from '@/lib/appFuncoes';
import { useMemberAppAuth } from '@/contexts/MemberAppAuthContext';

export default function ProtectedMemberAppRoute({ children }: { children: React.ReactNode }) {
  const { member, loading } = useMemberAppAuth();
  const { org } = useAppOrg();
  const { pathname } = useLocation();
  const { orgSlug } = useParams<{ orgSlug: string }>();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Carregando...</div>;
  if (!member) return <Navigate to={`/${orgSlug}/app/login`} replace />;
  // Função desligada pela cooperativa: volta ao início, mesmo por link direto
  if (!funcaoLigada(org?.app_features, funcaoDoCaminho(pathname))) return <Navigate to={`/${orgSlug}/app`} replace />;
  return <>{children}</>;
}
