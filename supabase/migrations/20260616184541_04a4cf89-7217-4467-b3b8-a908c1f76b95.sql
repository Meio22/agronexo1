CREATE OR REPLACE FUNCTION public.get_master_users_for_system_manager()
RETURNS TABLE (
  user_id uuid,
  organization_id uuid,
  role text,
  created_at timestamptz,
  profile_name text,
  profile_email text,
  profile_is_active boolean,
  organization_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_system_manager() THEN
    RAISE EXCEPTION 'Acesso negado: apenas Gestor do Sistema.';
  END IF;

  RETURN QUERY
  SELECT
    uo.user_id,
    uo.organization_id,
    uo.role::text,
    uo.created_at,
    p.name,
    p.email,
    p.is_active,
    o.name
  FROM public.user_organizations uo
  LEFT JOIN public.profiles p ON p.user_id = uo.user_id
  LEFT JOIN public.organizations o ON o.id = uo.organization_id
  WHERE uo.role IN ('owner','admin')
  ORDER BY o.name, uo.role;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_master_users_for_system_manager() TO authenticated;