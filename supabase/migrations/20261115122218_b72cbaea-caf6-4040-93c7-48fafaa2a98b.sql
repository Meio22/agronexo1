CREATE TABLE public.organization_api_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  service text NOT NULL CHECK (service IN ('deepseek','linkfy','uazapi','notaas','app_cooperado')),
  enabled boolean NOT NULL DEFAULT true,
  monthly_limit integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, service)
);
GRANT SELECT ON public.organization_api_limits TO authenticated;
GRANT ALL ON public.organization_api_limits TO service_role;
ALTER TABLE public.organization_api_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "gestor gerencia limites" ON public.organization_api_limits FOR ALL TO authenticated
  USING (public.is_system_manager()) WITH CHECK (public.is_system_manager());
GRANT INSERT, UPDATE, DELETE ON public.organization_api_limits TO authenticated;
CREATE POLICY "org ve seus limites" ON public.organization_api_limits FOR SELECT TO authenticated
  USING (public.user_has_org_access(organization_id));
CREATE TRIGGER trg_org_api_limits_upd BEFORE UPDATE ON public.organization_api_limits
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.api_usage_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  service text NOT NULL,
  action text,
  quantity integer NOT NULL DEFAULT 1,
  success boolean NOT NULL DEFAULT true,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_api_usage_org_service_date ON public.api_usage_log (organization_id, service, created_at);
GRANT SELECT ON public.api_usage_log TO authenticated;
GRANT ALL ON public.api_usage_log TO service_role;
ALTER TABLE public.api_usage_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "gestor ve uso" ON public.api_usage_log FOR SELECT TO authenticated USING (public.is_system_manager());
CREATE POLICY "org ve seu uso" ON public.api_usage_log FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE OR REPLACE FUNCTION public.get_api_usage_summary(p_month text, p_org uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_start timestamptz; v_end timestamptz; result jsonb;
BEGIN
  IF NOT (public.is_system_manager() OR (p_org IS NOT NULL AND public.user_has_org_access(p_org))) THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  v_start := (p_month || '-01')::date::timestamp AT TIME ZONE 'America/Sao_Paulo';
  v_end := ((p_month || '-01')::date + interval '1 month')::timestamp AT TIME ZONE 'America/Sao_Paulo';
  SELECT jsonb_agg(row_to_json(t)) INTO result FROM (
    SELECT o.id AS organization_id, o.name, o.slug, o.is_active,
      (SELECT COALESCE(sum(quantity),0) FROM api_usage_log l WHERE l.organization_id=o.id AND l.service='deepseek' AND l.success AND l.created_at>=v_start AND l.created_at<v_end) AS deepseek,
      (SELECT COALESCE(sum(quantity),0) FROM api_usage_log l WHERE l.organization_id=o.id AND l.service='linkfy' AND l.success AND l.created_at>=v_start AND l.created_at<v_end)
        + COALESCE((SELECT creditos_usados FROM prospeccao_credits pc WHERE pc.organization_id=o.id AND pc.mes_referencia::text LIKE p_month||'%' LIMIT 1),0) AS linkfy,
      (SELECT COALESCE(sum(quantity),0) FROM api_usage_log l WHERE l.organization_id=o.id AND l.service='uazapi' AND l.success AND l.created_at>=v_start AND l.created_at<v_end) AS uazapi,
      (SELECT count(*) FROM whatsapp_instances w WHERE w.organization_id=o.id) AS uazapi_instancias,
      (SELECT count(*) FROM nfe_documents n WHERE n.organization_id=o.id AND n.status='autorizada' AND n.created_at>=v_start AND n.created_at<v_end) AS notaas,
      (SELECT count(*) FROM nfe_documents n WHERE n.organization_id=o.id AND n.status IN ('rejeitada','cancelada') AND n.created_at>=v_start AND n.created_at<v_end) AS notaas_falhas,
      (SELECT count(*) FROM members m WHERE m.organization_id=o.id AND m.app_password_hash IS NOT NULL) AS app_cooperado,
      (SELECT count(*) FROM members m WHERE m.organization_id=o.id AND m.app_last_login_at>=v_start AND m.app_last_login_at<v_end) AS app_ativos,
      (SELECT count(*) FROM api_usage_log l WHERE l.organization_id=o.id AND NOT l.success AND l.created_at>=v_start AND l.created_at<v_end) AS erros,
      (SELECT COALESCE(jsonb_object_agg(service, jsonb_build_object('enabled',enabled,'limit',monthly_limit)),'{}'::jsonb) FROM organization_api_limits x WHERE x.organization_id=o.id) AS limits
    FROM organizations o
    WHERE p_org IS NULL OR o.id = p_org
    ORDER BY o.name
  ) t;
  RETURN COALESCE(result,'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.get_api_usage_summary(text, uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.get_api_usage_summary(text, uuid) TO authenticated;