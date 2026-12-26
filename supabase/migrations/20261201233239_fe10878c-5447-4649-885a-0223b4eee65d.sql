CREATE OR REPLACE FUNCTION public.get_user_contract(_user_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT eu.contract_id
  FROM public.external_users eu
  JOIN public.contracts c ON c.id = eu.contract_id
  WHERE eu.user_id = _user_id
    AND eu.is_active = true
    AND COALESCE(c.is_active, true) = true
    AND c.delivered_at IS NULL
    AND (c.start_date IS NULL OR c.start_date <= (now() AT TIME ZONE 'America/Sao_Paulo')::date)
    AND (c.end_date IS NULL OR c.end_date >= (now() AT TIME ZONE 'America/Sao_Paulo')::date)
  LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.get_user_contract_producers(_user_id uuid)
 RETURNS TABLE(member_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT DISTINCT cpm.member_id
  FROM public.contract_products cp
  JOIN public.contract_product_members cpm ON cpm.contract_product_id = cp.id
  WHERE cp.contract_id = public.get_user_contract(_user_id)
$function$;