import { useEffect, useState } from 'react';
import { useOrganization } from '@/contexts/OrganizationContext';
import { supabase } from '@/integrations/supabase/client';

export type OrgType = 'cooperativa' | 'prefeitura' | 'associacao' | null;

export const useOrgType = () => {
  const { currentOrganization } = useOrganization();
  const [orgType, setOrgType] = useState<OrgType>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchOrgType = async () => {
      if (!currentOrganization?.id) {
        setOrgType(null);
        setLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase
          .from('organizations')
          .select('org_type')
          .eq('id', currentOrganization.id)
          .single();

        if (error) {
          console.error('Error fetching org type:', error);
          setOrgType(null);
        } else {
          setOrgType((data?.org_type as OrgType) || 'cooperativa');
        }
      } catch (err) {
        console.error('Error in useOrgType:', err);
        setOrgType(null);
      } finally {
        setLoading(false);
      }
    };

    fetchOrgType();
  }, [currentOrganization?.id]);

  const isPrefeitura = () => orgType === 'prefeitura';
  const isCooperativa = () => orgType === 'cooperativa' || orgType === 'associacao';

  return { orgType, loading, isPrefeitura, isCooperativa };
};
