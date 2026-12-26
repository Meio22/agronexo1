CREATE OR REPLACE FUNCTION public.get_my_client_org_slug()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT o.slug
  FROM public.external_users eu
  JOIN public.contracts c ON c.id = eu.contract_id
  JOIN public.organizations o ON o.id = c.organization_id
  WHERE eu.user_id = auth.uid()
  ORDER BY eu.is_active DESC, eu.created_at DESC
  LIMIT 1
$function$;
REVOKE EXECUTE ON FUNCTION public.get_my_client_org_slug() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_client_org_slug() TO authenticated;