import { Navigate, useParams } from 'react-router-dom';
import { useMemberAppAuth } from '@/contexts/MemberAppAuthContext';

export default function ProtectedMemberAppRoute({ children }: { children: React.ReactNode }) {
  const { member, loading } = useMemberAppAuth();
  const { orgSlug } = useParams<{ orgSlug: string }>();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Carregando...</div>;
  if (!member) return <Navigate to={`/${orgSlug}/app/login`} replace />;
  return <>{children}</>;
}
