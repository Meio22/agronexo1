import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { UserProfile } from '@/hooks/useUserProfile';
import { canAccessPath, firstAllowedPath, type PagePermission } from '@/lib/pagePermissions';

const NONE: PagePermission[] = [];

/** Permissões de página do usuário conectado. Administrador ativo sempre tem acesso a tudo. */
export function usePageAccess(profile: UserProfile | null) {
  const needsCheck = !!profile && profile.is_active && profile.role !== 'admin';

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['my-page-permissions', profile?.user_id],
    enabled: needsCheck,
    staleTime: 30_000,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_permissions')
        .select('page_route, can_access')
        .eq('user_id', profile!.user_id);
      if (error) throw error;
      return data as PagePermission[];
    },
  });

  const permissions = data ?? NONE;
  return {
    loading: needsCheck && isPending,
    // Falha ao atualizar uma lista já carregada mantém a última lista conhecida.
    failed: needsCheck && isError && !data,
    retry: () => { void refetch(); },
    canAccess: (path: string) =>
      !!profile?.is_active && (!needsCheck || (!!data && canAccessPath(permissions, path))),
    firstAllowed: () => firstAllowedPath(permissions),
  };
}
