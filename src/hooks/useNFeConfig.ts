import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useOrganizationId } from './useOrganizationId';
import type { Database } from '@/integrations/supabase/types';

export type NFeConfig = Database['public']['Tables']['organization_nfe_configs']['Row'];

export function useNFeConfig() {
  const organizationId = useOrganizationId();
  const [config, setConfig] = useState<NFeConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchConfig = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('organization_nfe_configs')
        .select('*')
        .eq('organization_id', organizationId)
        .single();
      if (error && error.code !== 'PGRST116') throw error;
      setConfig(data || null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  const saveConfig = async (values: Partial<NFeConfig>) => {
    if (!organizationId) return { error: 'Organização não selecionada' };
    try {
      const payload = {
        ...values,
        organization_id: organizationId,
      };
      const { data, error } = await supabase
        .from('organization_nfe_configs')
        .upsert(payload as any, { onConflict: 'organization_id' })
        .select()
        .single();
      if (error) throw error;
      setConfig(data);
      return { data };
    } catch (err: any) {
      return { error: err.message };
    }
  };

  const syncPendingSequence = async () => {
    if (!organizationId) return { error: 'Organização não selecionada' };
    try {
      const { data, error } = await supabase.functions.invoke('nfe-status', {
        body: { organization_id: organizationId, refresh_pending: true },
      });
      if (error) {
        let message = error instanceof Error ? error.message : String(error);
        try {
          const body = await (error as any)?.context?.json?.();
          message = body?.details?.detail || body?.error || message;
        } catch { /* mantém mensagem original */ }
        return { error: message };
      }
      await fetchConfig();
      return { data };
    } catch (err: any) {
      return { error: err.message };
    }
  };

  return { config, loading, error, refetch: fetchConfig, saveConfig, syncPendingSequence };
}
