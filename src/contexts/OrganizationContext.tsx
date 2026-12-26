import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  cnpj: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  logo_url: string | null;
  is_active: boolean | null;
}

export interface UserOrganization {
  id: string;
  organization_id: string;
  role: 'owner' | 'admin' | 'manager' | 'user';
  is_default: boolean;
  organization: Organization;
}

interface OrganizationContextType {
  currentOrganization: Organization | null;
  userOrganizations: UserOrganization[];
  organizationRole: 'owner' | 'admin' | 'manager' | 'user' | null;
  loading: boolean;
  error: string | null;
  switchOrganization: (organizationId: string) => Promise<void>;
  isOrgAdmin: () => boolean;
  isOrgManager: () => boolean;
  hasOrgRole: (requiredRole: 'owner' | 'admin' | 'manager' | 'user') => boolean;
  refetch: () => Promise<void>;
}

const OrganizationContext = createContext<OrganizationContextType | undefined>(undefined);

export const useOrganization = () => {
  const context = useContext(OrganizationContext);
  if (context === undefined) {
    throw new Error('useOrganization deve ser usado dentro de um OrganizationProvider');
  }
  return context;
};

// Role hierarchy for permission checks
const ROLE_HIERARCHY: Record<string, number> = {
  owner: 0,
  admin: 1,
  manager: 2,
  user: 3
};

export const OrganizationProvider = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  const [currentOrganization, setCurrentOrganization] = useState<Organization | null>(null);
  const [userOrganizations, setUserOrganizations] = useState<UserOrganization[]>([]);
  const [organizationRole, setOrganizationRole] = useState<'owner' | 'admin' | 'manager' | 'user' | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchUserOrganizations = useCallback(async () => {
    if (!user) {
      setCurrentOrganization(null);
      setUserOrganizations([]);
      setOrganizationRole(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Fetch all organizations the user belongs to
      const { data: userOrgs, error: orgsError } = await supabase
        .from('user_organizations')
        .select(`
          id,
          organization_id,
          role,
          is_default,
          organization:organizations(
            id,
            name,
            slug,
            cnpj,
            email,
            phone,
            address,
            city,
            state,
            logo_url,
            is_active
          )
        `)
        .eq('user_id', user.id);

      if (orgsError) {
        console.error('Error fetching user organizations:', orgsError);
        setError('Erro ao carregar organizações');
        setLoading(false);
        return;
      }

      if (!userOrgs || userOrgs.length === 0) {
        console.log('No organizations found for user');
        setUserOrganizations([]);
        setCurrentOrganization(null);
        setOrganizationRole(null);
        setLoading(false);
        return;
      }

      // Transform data to match our interface
      const transformedOrgs: UserOrganization[] = userOrgs.map((uo: any) => ({
        id: uo.id,
        organization_id: uo.organization_id,
        role: uo.role as 'owner' | 'admin' | 'manager' | 'user',
        is_default: uo.is_default,
        organization: uo.organization as Organization
      }));

      setUserOrganizations(transformedOrgs);

      // Find the default organization or use the first one
      const defaultOrg = transformedOrgs.find(uo => uo.is_default) || transformedOrgs[0];
      
      if (defaultOrg) {
        setCurrentOrganization(defaultOrg.organization);
        setOrganizationRole(defaultOrg.role);
      }

    } catch (err) {
      console.error('Error in fetchUserOrganizations:', err);
      setError('Erro inesperado ao carregar organizações');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchUserOrganizations();
  }, [fetchUserOrganizations]);

  const switchOrganization = async (organizationId: string) => {
    if (!user) return;

    const targetOrg = userOrganizations.find(uo => uo.organization_id === organizationId);
    if (!targetOrg) {
      console.error('Organization not found in user organizations');
      return;
    }

    try {
      // Update is_default in database
      // First, set all to false
      await supabase
        .from('user_organizations')
        .update({ is_default: false })
        .eq('user_id', user.id);

      // Then set the new default
      await supabase
        .from('user_organizations')
        .update({ is_default: true })
        .eq('user_id', user.id)
        .eq('organization_id', organizationId);

      // Update local state
      setCurrentOrganization(targetOrg.organization);
      setOrganizationRole(targetOrg.role);
      
      // Update the local userOrganizations state to reflect the change
      setUserOrganizations(prev => 
        prev.map(uo => ({
          ...uo,
          is_default: uo.organization_id === organizationId
        }))
      );

      console.log('Switched to organization:', targetOrg.organization.name);
    } catch (err) {
      console.error('Error switching organization:', err);
    }
  };

  const isOrgAdmin = () => {
    return organizationRole === 'owner' || organizationRole === 'admin';
  };

  const isOrgManager = () => {
    return organizationRole === 'owner' || organizationRole === 'admin' || organizationRole === 'manager';
  };

  const hasOrgRole = (requiredRole: 'owner' | 'admin' | 'manager' | 'user') => {
    if (!organizationRole) return false;
    
    const userLevel = ROLE_HIERARCHY[organizationRole];
    const requiredLevel = ROLE_HIERARCHY[requiredRole];
    
    // Lower number = higher privilege
    return userLevel <= requiredLevel;
  };

  const value: OrganizationContextType = {
    currentOrganization,
    userOrganizations,
    organizationRole,
    loading,
    error,
    switchOrganization,
    isOrgAdmin,
    isOrgManager,
    hasOrgRole,
    refetch: fetchUserOrganizations
  };

  return (
    <OrganizationContext.Provider value={value}>
      {children}
    </OrganizationContext.Provider>
  );
};
