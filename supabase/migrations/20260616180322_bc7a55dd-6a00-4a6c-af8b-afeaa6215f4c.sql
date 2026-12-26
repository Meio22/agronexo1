
CREATE OR REPLACE FUNCTION public.system_manager_exists()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'system_manager')
$$;

GRANT EXECUTE ON FUNCTION public.system_manager_exists() TO anon, authenticated;
