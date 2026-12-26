
-- ============================================
-- Compras Coletivas (Group Purchase Campaigns)
-- ============================================

-- Campaigns
CREATE TABLE public.purchase_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  photo_url TEXT,
  unit TEXT NOT NULL DEFAULT 'un',
  estimated_price NUMERIC(14,2),
  min_quantity NUMERIC(14,3),
  max_quantity NUMERIC(14,3),
  starts_at DATE NOT NULL,
  ends_at DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','aberta','encerrada','cotando','fechada','cancelada')),
  final_price NUMERIC(14,2),
  winning_quote_id UUID,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_campaigns TO authenticated;
GRANT ALL ON public.purchase_campaigns TO service_role;

ALTER TABLE public.purchase_campaigns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members manage campaigns"
ON public.purchase_campaigns FOR ALL
TO authenticated
USING (public.user_has_org_access(organization_id))
WITH CHECK (public.user_has_org_access(organization_id));

CREATE TRIGGER trg_purchase_campaigns_updated_at
BEFORE UPDATE ON public.purchase_campaigns
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_purchase_campaigns_org ON public.purchase_campaigns(organization_id);
CREATE INDEX idx_purchase_campaigns_status ON public.purchase_campaigns(organization_id, status);

-- Adhesions
CREATE TABLE public.purchase_campaign_adhesions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.purchase_campaigns(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  quantity NUMERIC(14,3) NOT NULL CHECK (quantity > 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, member_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_campaign_adhesions TO authenticated;
GRANT ALL ON public.purchase_campaign_adhesions TO service_role;

ALTER TABLE public.purchase_campaign_adhesions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members manage adhesions"
ON public.purchase_campaign_adhesions FOR ALL
TO authenticated
USING (public.user_has_org_access(organization_id))
WITH CHECK (public.user_has_org_access(organization_id));

CREATE TRIGGER trg_purchase_campaign_adhesions_updated_at
BEFORE UPDATE ON public.purchase_campaign_adhesions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_pca_campaign ON public.purchase_campaign_adhesions(campaign_id);
CREATE INDEX idx_pca_member ON public.purchase_campaign_adhesions(member_id);

-- Quotes
CREATE TABLE public.purchase_campaign_quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.purchase_campaigns(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  supplier_name TEXT NOT NULL,
  supplier_contact TEXT,
  unit_price NUMERIC(14,2) NOT NULL,
  delivery_days INTEGER,
  payment_terms TEXT,
  notes TEXT,
  is_winner BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_campaign_quotes TO authenticated;
GRANT ALL ON public.purchase_campaign_quotes TO service_role;

ALTER TABLE public.purchase_campaign_quotes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members manage quotes"
ON public.purchase_campaign_quotes FOR ALL
TO authenticated
USING (public.user_has_org_access(organization_id))
WITH CHECK (public.user_has_org_access(organization_id));

CREATE TRIGGER trg_purchase_campaign_quotes_updated_at
BEFORE UPDATE ON public.purchase_campaign_quotes
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_pcq_campaign ON public.purchase_campaign_quotes(campaign_id);

-- Date validation trigger
CREATE OR REPLACE FUNCTION public.validate_purchase_campaign_dates()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.ends_at < NEW.starts_at THEN
    RAISE EXCEPTION 'A data de término deve ser maior ou igual à data de início.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_purchase_campaign_dates
BEFORE INSERT OR UPDATE ON public.purchase_campaigns
FOR EACH ROW EXECUTE FUNCTION public.validate_purchase_campaign_dates();
