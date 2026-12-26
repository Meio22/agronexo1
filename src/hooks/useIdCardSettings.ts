import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export type IdCardLayout = 'classic' | 'modern' | 'minimal';
export type IdCardLogoPosition = 'top_left' | 'top_right' | 'bottom_left' | 'bottom_right';

export interface IdCardSettings {
  id?: string;
  organization_id: string;
  layout_variant: IdCardLayout;
  logo_position: IdCardLogoPosition;
  color_primary: string;
  color_secondary: string;
  color_light_bg: string;
  color_label: string;
  color_text_on_primary: string;
  color_text_on_white: string;
  validity_months: number;
  show_barcode: boolean;
  show_signatures: boolean;
}

export const DEFAULT_ID_CARD_SETTINGS: Omit<IdCardSettings, 'organization_id'> = {
  layout_variant: 'classic',
  logo_position: 'bottom_right',
  color_primary: '#38761D',
  color_secondary: '#7E57A4',
  color_light_bg: '#E8F5E1',
  color_label: '#B4DCAA',
  color_text_on_primary: '#FFFFFF',
  color_text_on_white: '#333333',
  validity_months: 12,
  show_barcode: true,
  show_signatures: true,
};

export function useIdCardSettings(organizationId: string | null) {
  const [settings, setSettings] = useState<IdCardSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('id_card_settings' as any)
        .select('*')
        .eq('organization_id', organizationId)
        .maybeSingle();
      if (error && (error as any).code !== 'PGRST116') throw error;
      if (data) {
        setSettings(data as any);
      } else {
        setSettings({ organization_id: organizationId, ...DEFAULT_ID_CARD_SETTINGS });
      }
    } catch (e) {
      console.error('load id_card_settings', e);
      setSettings({ organization_id: organizationId, ...DEFAULT_ID_CARD_SETTINGS });
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    load();
  }, [load]);

  const save = useCallback(async (next: IdCardSettings) => {
    if (!organizationId) return { error: new Error('Sem organização') };
    setSaving(true);
    try {
      const payload = { ...next, organization_id: organizationId };
      const { data, error } = await supabase
        .from('id_card_settings' as any)
        .upsert(payload, { onConflict: 'organization_id' })
        .select()
        .maybeSingle();
      if (error) throw error;
      if (data) setSettings(data as any);
      return { error: null };
    } catch (e: any) {
      console.error('save id_card_settings', e);
      return { error: e };
    } finally {
      setSaving(false);
    }
  }, [organizationId]);

  const reset = useCallback(() => {
    if (!organizationId) return;
    setSettings({ organization_id: organizationId, ...DEFAULT_ID_CARD_SETTINGS });
  }, [organizationId]);

  return { settings, setSettings, loading, saving, save, reset, reload: load };
}
