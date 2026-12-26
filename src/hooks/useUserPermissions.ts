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
    setUserPagePermission,
    getUserPermissions,
    refetch: fetchPermissions
  };
}