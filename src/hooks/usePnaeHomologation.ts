import { pnaeDb } from '@/lib/pnaeDb';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOrganization } from '@/contexts/OrganizationContext';

export const usePnaeHomologation = () => {
  const { currentOrganization } = useOrganization();

  return useQuery({
    queryKey: ['pnae-homologation', currentOrganization?.id],
    queryFn: async () => {
      if (!currentOrganization?.id) return null;
      const { data } = await pnaeDb
        .from('pnae_cooperativas')
        .select('id, status_homologacao')
        .eq('organization_id', currentOrganization.id)
        .eq('status_homologacao', 'homologada')
        .maybeSingle();
      return data;
    },
    enabled: !!currentOrganization?.id,
  });
};
