
-- Helper function: identifica o Gestor do Sistema
CREATE OR REPLACE FUNCTION public.is_system_manager()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'system_manager'
  )
$$;

-- ===== organizations =====
CREATE POLICY "System managers can view all organizations"
ON public.organizations FOR SELECT TO authenticated
USING (public.is_system_manager());

CREATE POLICY "System managers can insert organizations"
ON public.organizations FOR INSERT TO authenticated
WITH CHECK (public.is_system_manager());

CREATE POLICY "System managers can update organizations"
ON public.organizations FOR UPDATE TO authenticated
USING (public.is_system_manager())
WITH CHECK (public.is_system_manager());

CREATE POLICY "System managers can delete organizations"
ON public.organizations FOR DELETE TO authenticated
USING (public.is_system_manager());

-- ===== user_organizations =====
CREATE POLICY "System managers can view all memberships"
ON public.user_organizations FOR SELECT TO authenticated
USING (public.is_system_manager());

CREATE POLICY "System managers can insert memberships"
ON public.user_organizations FOR INSERT TO authenticated
WITH CHECK (public.is_system_manager());

CREATE POLICY "System managers can update memberships"
ON public.user_organizations FOR UPDATE TO authenticated
USING (public.is_system_manager())
WITH CHECK (public.is_system_manager());

CREATE POLICY "System managers can delete memberships"
ON public.user_organizations FOR DELETE TO authenticated
USING (public.is_system_manager());

-- ===== profiles =====
CREATE POLICY "System managers can view all profiles"
ON public.profiles FOR SELECT TO authenticated
USING (public.is_system_manager());

CREATE POLICY "System managers can update all profiles"
ON public.profiles FOR UPDATE TO authenticated
USING (public.is_system_manager())
WITH CHECK (public.is_system_manager());

-- ===== user_roles =====
CREATE POLICY "System managers can view all roles"
ON public.user_roles FOR SELECT TO authenticated
USING (public.is_system_manager());

CREATE POLICY "System managers can insert roles"
ON public.user_roles FOR INSERT TO authenticated
WITH CHECK (public.is_system_manager());

CREATE POLICY "System managers can delete roles"
ON public.user_roles FOR DELETE TO authenticated
USING (public.is_system_manager());

-- ===== RPC: métricas consolidadas =====
CREATE OR REPLACE FUNCTION public.get_system_metrics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result jsonb;
  by_org jsonb;
  monthly jsonb;
BEGIN
  IF NOT public.is_system_manager() THEN
    RAISE EXCEPTION 'Acesso negado: apenas Gestor do Sistema.';
  END IF;

  SELECT jsonb_agg(row_to_json(t)) INTO by_org FROM (
    SELECT
      o.id,
      o.name,
      o.is_active,
      (SELECT count(*) FROM public.members m WHERE m.organization_id = o.id) AS total_members,
      (SELECT count(*) FROM public.member_production mp WHERE mp.organization_id = o.id) AS total_productions,
      (SELECT COALESCE(sum(mp.quantity),0) FROM public.member_production mp WHERE mp.organization_id = o.id) AS production_volume,
      (SELECT count(*) FROM public.contracts c WHERE c.organization_id = o.id) AS total_contracts
    FROM public.organizations o
    ORDER BY o.name
  ) t;

  SELECT jsonb_agg(row_to_json(m)) INTO monthly FROM (
    SELECT
      to_char(date_trunc('month', mp.created_at AT TIME ZONE 'America/Sao_Paulo'), 'YYYY-MM') AS month,
      count(*)::int AS productions,
      COALESCE(sum(mp.quantity),0)::numeric AS volume
    FROM public.member_production mp
    WHERE mp.created_at >= (now() - interval '12 months')
    GROUP BY 1
    ORDER BY 1
  ) m;

  SELECT jsonb_build_object(
    'totals', jsonb_build_object(
      'organizations', (SELECT count(*) FROM public.organizations),
      'organizations_active', (SELECT count(*) FROM public.organizations WHERE is_active = true),
      'members', (SELECT count(*) FROM public.members),
      'productions', (SELECT count(*) FROM public.member_production),
      'production_volume', (SELECT COALESCE(sum(quantity),0) FROM public.member_production),
      'contracts', (SELECT count(*) FROM public.contracts),
      'master_users', (
        SELECT count(*) FROM public.user_organizations
        WHERE role IN ('owner','admin')
      )
    ),
    'by_organization', COALESCE(by_org, '[]'::jsonb),
    'monthly_productions', COALESCE(monthly, '[]'::jsonb)
  ) INTO result;

  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_system_metrics() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_system_manager() TO authenticated;
