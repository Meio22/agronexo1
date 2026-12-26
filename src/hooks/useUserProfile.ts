import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';

export interface UserProfile {
  id: string;
  user_id: string;
  name: string;
  email: string;
  role: 'admin' | 'user' | 'external';
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ExternalUserInfo {
  contract_id: string;
  contract_name: string;
}

export function useUserProfile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [impersonatingUserId, setImpersonatingUserId] = useState<string | null>(null);
  const [externalUserInfo, setExternalUserInfo] = useState<ExternalUserInfo | null>(null);

  useEffect(() => {
    if (user) {
      fetchProfile();
    } else {
      setProfile(null);
      setExternalUserInfo(null);
      setLoading(false);
    }
  }, [user]);

  const fetchProfile = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        console.error('Error fetching profile:', error);
        return;
      }

      if (!data) {
        // Criar perfil se não existir
        const { data: newProfile, error: createError } = await supabase
          .from('profiles')
          .insert({
            user_id: user.id,
            name: user.user_metadata?.name || user.email?.split('@')[0] || 'Usuário',
            email: user.email || '',
            role: 'user'
          })
          .select()
          .single();

        if (createError) {
          console.error('Error creating profile:', createError);
          return;
        }

        setProfile(newProfile as UserProfile);
        
        // Criar role de usuário na nova tabela user_roles
        await supabase.from('user_roles').insert({
          user_id: user.id,
          role: 'user'
        });
      } else {
        setProfile(data as UserProfile);
        
        // Sync user_roles para evitar inconsistências com RLS
        const { data: extRole } = await supabase
          .from('user_roles').select('id').eq('user_id', user.id).eq('role', 'external').maybeSingle();
        if (extRole && data.role !== 'external') {
          // Acesso de cliente nunca vira usuário interno
          setProfile({ ...(data as UserProfile), role: 'external' });
        }
        if (!extRole && (data.role === 'admin' || data.role === 'user')) {
          const rolesToSync: Array<'admin' | 'user'> = data.role === 'admin' ? ['admin', 'user'] : ['user'];
          for (const role of rolesToSync) {
            await supabase.from('user_roles').upsert(
              { user_id: user.id, role },
              { onConflict: 'user_id,role' }
            );
          }
        }
        
        // Buscar informações de usuário externo se o role for external
        if (data.role === 'external') {
          const { data: externalData } = await supabase
            .from('external_users')
            .select('contract_id, contracts(name)')
            .eq('user_id', user.id)
            .eq('is_active', true)
            .single();
          
          if (externalData) {
            setExternalUserInfo({
              contract_id: externalData.contract_id,
              contract_name: (externalData.contracts as any)?.name || ''
            });
          }
        }
      }
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const isAdmin = () => {
    return profile?.role === 'admin' && profile?.is_active;
  };

  const isExternalUser = () => {
    return profile?.role === 'external' && profile?.is_active;
  };

  const hasAccess = (requiredRole: 'admin' | 'user' = 'user') => {
    if (!profile || !profile.is_active) return false;
    
    if (requiredRole === 'admin') {
      return profile.role === 'admin';
    }
    
    return true; // Usuários básicos têm acesso a funcionalidades básicas
  };

  const getUserContract = () => {
    return externalUserInfo;
  };

  const hasPageAccess = async (pageRoute: string) => {
    if (!profile || !profile.is_active) {
      console.log('hasPageAccess: No active profile');
      return false;
    }
    
    // Se admin estiver personificando outro usuário, verificar permissões desse usuário
    const checkUserId = impersonatingUserId || profile.user_id;
    const isCheckingOtherUser = impersonatingUserId && impersonatingUserId !== profile.user_id;
    
    // Se estiver verificando outro usuário, pular verificação de admin
    if (!isCheckingOtherUser && profile.role === 'admin') {
      console.log('hasPageAccess: Admin user, allowing access');
      return true;
    }
    
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await supabase
        .from('user_permissions')
        .select('can_access')
        .eq('user_id', checkUserId)
        .eq('page_route', pageRoute)
        .maybeSingle();

      console.log('hasPageAccess check:', {
        userId: checkUserId,
        pageRoute,
        data,
        error: error?.message,
        impersonating: !!impersonatingUserId
      });

      if (error && error.code !== 'PGRST116') {
        console.error('Error checking page access:', error);
        return false; // Default to deny access on error
      }

      // Se não há permissão específica definida, permitir acesso (comportamento padrão)
      // Se há permissão definida, usar o valor can_access
      const hasAccess = data ? data.can_access : true;
      console.log('hasPageAccess result:', hasAccess);
      return hasAccess;
    } catch (error) {
      console.error('Error:', error);
      return false; // Default to deny access on error
    }
  };

  const impersonateUser = (userId: string | null) => {
    setImpersonatingUserId(userId);
    console.log('Impersonating user:', userId);
  };

  return {
    profile,
    loading,
    isAdmin,
    isExternalUser,
    hasAccess,
    hasPageAccess,
    impersonateUser,
    impersonatingUserId,
    getUserContract,
    refetch: fetchProfile
  };
}