
-- 1) Senha do app no members
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS app_password_hash text,
  ADD COLUMN IF NOT EXISTS app_password_set_at timestamptz,
  ADD COLUMN IF NOT EXISTS app_last_login_at timestamptz;

-- 2) Planejamento anual
CREATE TABLE IF NOT EXISTS public.member_production_plan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  product_type text NOT NULL,
  year int NOT NULL,
  month int NOT NULL CHECK (month BETWEEN 1 AND 12),
  estimated_quantity numeric NOT NULL DEFAULT 0,
  unit text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (member_id, product_type, year, month)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_production_plan TO authenticated;
GRANT ALL ON public.member_production_plan TO service_role;

ALTER TABLE public.member_production_plan ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view production plans"
  ON public.member_production_plan FOR SELECT TO authenticated
  USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org admins can manage production plans"
  ON public.member_production_plan FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, 'admin'::org_role))
  WITH CHECK (public.has_org_role(organization_id, 'admin'::org_role));

CREATE POLICY "Service role full access plans"
  ON public.member_production_plan FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE TRIGGER update_member_production_plan_updated_at
  BEFORE UPDATE ON public.member_production_plan
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_mpp_member_year ON public.member_production_plan(member_id, year);
CREATE INDEX IF NOT EXISTS idx_mpp_org ON public.member_production_plan(organization_id);
