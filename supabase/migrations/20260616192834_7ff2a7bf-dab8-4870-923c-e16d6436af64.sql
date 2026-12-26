
CREATE TABLE public.id_card_settings (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  organization_id uuid NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  layout_variant text NOT NULL DEFAULT 'classic',
  logo_position text NOT NULL DEFAULT 'bottom_right',
  color_primary text NOT NULL DEFAULT '#38761D',
  color_secondary text NOT NULL DEFAULT '#7E57A4',
  color_light_bg text NOT NULL DEFAULT '#E8F5E1',
  color_label text NOT NULL DEFAULT '#B4DCAA',
  color_text_on_primary text NOT NULL DEFAULT '#FFFFFF',
  color_text_on_white text NOT NULL DEFAULT '#333333',
  validity_months integer NOT NULL DEFAULT 12,
  show_barcode boolean NOT NULL DEFAULT true,
  show_signatures boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.id_card_settings TO authenticated;
GRANT ALL ON public.id_card_settings TO service_role;

ALTER TABLE public.id_card_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members of org can view id_card_settings"
  ON public.id_card_settings FOR SELECT
  TO authenticated
  USING (public.user_has_org_access(organization_id));

CREATE POLICY "Admins can insert id_card_settings"
  ON public.id_card_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.has_org_role(organization_id, 'admin'));

CREATE POLICY "Admins can update id_card_settings"
  ON public.id_card_settings FOR UPDATE
  TO authenticated
  USING (public.has_org_role(organization_id, 'admin'))
  WITH CHECK (public.has_org_role(organization_id, 'admin'));

CREATE POLICY "Admins can delete id_card_settings"
  ON public.id_card_settings FOR DELETE
  TO authenticated
  USING (public.has_org_role(organization_id, 'admin'));

CREATE TRIGGER trg_id_card_settings_updated_at
  BEFORE UPDATE ON public.id_card_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
