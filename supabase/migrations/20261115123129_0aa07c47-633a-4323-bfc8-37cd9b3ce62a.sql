CREATE OR REPLACE FUNCTION public.get_org_metrics(p_org uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_start timestamptz := date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo';
BEGIN
  IF NOT public.is_system_manager() THEN RAISE EXCEPTION 'Acesso negado: apenas Gestor do Sistema.'; END IF;
  RETURN jsonb_build_object(
    'members', (SELECT count(*) FROM members WHERE organization_id=p_org),
    'members_active', (SELECT count(*) FROM members WHERE organization_id=p_org AND status='active'),
    'productions', (SELECT count(*) FROM member_production WHERE organization_id=p_org),
    'production_volume', (SELECT COALESCE(sum(quantity),0) FROM member_production WHERE organization_id=p_org),
    'contracts', (SELECT count(*) FROM contracts WHERE organization_id=p_org),
    'nfe_month', (SELECT count(*) FROM nfe_documents WHERE organization_id=p_org AND status='autorizada' AND created_at>=v_start),
    'app_users', (SELECT count(*) FROM members WHERE organization_id=p_org AND app_password_hash IS NOT NULL),
    'users', (SELECT count(*) FROM user_organizations WHERE organization_id=p_org)
  );
END $$;
REVOKE ALL ON FUNCTION public.get_org_metrics(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.get_org_metrics(uuid) TO authenticated;