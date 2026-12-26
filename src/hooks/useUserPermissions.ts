import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useUserProfile } from '@/hooks/useUserProfile';

export interface UserPermission {
  id: string;
  user_id: string;
  page_route: string;
  can_access: boolean;
  created_at: string;
  updated_at: string;
}

export const AVAILABLE_PAGES = [
  { route: '/', name: 'Dashboard' },
  { route: '/members', name: 'Membros' },
  { route: '/production', name: 'Produção' },
  { route: '/production-calendar', name: 'Calendário de Produção' },
  { route: '/contracts', name: 'Contratos' },
  { route: '/marketplace', name: 'Marketplace' },
  { route: '/pnae-cooperativa', name: 'Radar PNAE' },
  { route: '/delivery-points', name: 'Pontos de Entrega' },
  { route: '/delivery-routes', name: 'Rotas de Coleta' },
  { route: '/drivers', name: 'Motoristas' },
  { route: '/vehicles', name: 'Veículos' },
  { route: '/stock', name: 'Estoque' },
  { route: '/delivery-routes-out', name: 'Rotas de Entrega' },
  { route: '/cashflow', name: 'Fluxo de Caixa' },
  { route: '/stores', name: 'Lojas' },
  { route: '/app-cooperado', name: 'App do Cooperado' },
  { route: '/monitoring', name: 'Monitoramento' },
  { route: '/settings', name: 'Configurações' }
];

export function useUserPermissions() {
  const { user } = useAuth();
  const { profile, isAdmin } = useUserProfile();
  const [permissions, setPermissions] = useState<UserPermission[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPermissions = async () => {
    if (!user || !isAdmin()) return;

    try {
      const { data, error } = await supabase
        .from('user_permissions')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching user permissions:', error);
        return;
      }

      setPermissions(data as UserPermission[]);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (profile) {
      fetchPermissions();
    } else {
      setLoading(false);
    }
  }, [profile]);

  const hasPageAccess = async (userId: string, pageRoute: string) => {
    try {
      const { data, error } = await supabase
        .from('user_permissions')
        .select('can_access')
        .eq('user_id', userId)
        .eq('page_route', pageRoute)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        console.error('Error checking page access:', error);
        return true; // Default to allow access on error
      }

      // If no specific permission is set, default to true (allow access)
      return data ? data.can_access : true;
    } catch (error) {
      console.error('Error:', error);
      return true; // Default to allow access on error
    }
  };

  const setUserPagePermission = async (userId: string, pageRoute: string, canAccess: boolean) => {
    try {
      console.log('Setting permission:', { userId, pageRoute, canAccess });
      
      const { error } = await supabase
        .from('user_permissions')
        .upsert({
          user_id: userId,
          page_route: pageRoute,
          can_access: canAccess
        }, {
          onConflict: 'user_id,page_route'
        });

      if (error) {
        console.error('Error upserting permission:', error);
        throw error;
      }

      console.log('Permission set successfully');
      await fetchPermissions();
      return { success: true };
    } catch (error) {
      console.error('Error setting user permission:', error);
      return { success: false, error };
    }
  };

  const getUserPermissions = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('user_permissions')
        .select('*')
        .eq('user_id', userId);

      if (error) {
        console.error('Error fetching user permissions:', error);
        return [];
      }

      return data as UserPermission[];
    } catch (error) {
      console.error('Error:', error);
      return [];
    }
  };

  return {
    permissions,
    loading,
    hasPageAccess,
    setUserPagePermission,
    getUserPermissions,
    refetch: fetchPermissions
  };
}