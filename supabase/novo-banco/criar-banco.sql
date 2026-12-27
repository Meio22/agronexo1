-- Agronexo: cria o banco completo em um projeto Supabase NOVO e vazio.
-- Rode uma única vez no SQL Editor. Se algo falhar, nada é criado.
BEGIN;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public') THEN
    RAISE EXCEPTION 'Este banco já tem tabelas. Este arquivo é só para um projeto novo; nada foi alterado.';
  END IF;
END $$;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
-- O Supabase libera tudo por padrão a cada tabela criada; aqui cada permissão é dada explicitamente.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
SET LOCAL check_function_bodies = false;

CREATE SCHEMA private;

CREATE TYPE public.app_role AS ENUM (
    'admin',
    'user',
    'external',
    'system_manager'
);

CREATE TYPE public.cooperative_document_type AS ENUM (
    'certidao_federal',
    'certidao_estadual',
    'certidao_municipal',
    'certidao_trabalhista',
    'certidao_fgts',
    'alvara_funcionamento',
    'licenca_operacao',
    'licenca_sanitaria',
    'licenca_ambiental',
    'dedetizacao',
    'laudo_bombeiros',
    'avcb',
    'outro'
);

CREATE TYPE public.government_program_type AS ENUM (
    'PAA',
    'PNAE',
    'BOTH'
);

CREATE TYPE public.lead_prioridade AS ENUM (
    'baixa',
    'media',
    'alta'
);

CREATE TYPE public.lead_status AS ENUM (
    'novo',
    'contato',
    'proposta',
    'negociacao',
    'convertido',
    'perdido'
);

CREATE TYPE public.nfe_operation_type AS ENUM (
    'saida',
    'entrada'
);

CREATE TYPE public.nfe_purpose AS ENUM (
    'normal',
    'complementar',
    'ajuste',
    'devolucao'
);

CREATE TYPE public.nfe_source_type AS ENUM (
    'venda_avulsa',
    'pedido_catalogo',
    'pedido_whatsapp',
    'contrato_pnae',
    'contrato_paa'
);

CREATE TYPE public.nfe_status AS ENUM (
    'rascunho',
    'enviada',
    'autorizada',
    'rejeitada',
    'cancelada',
    'denegada',
    'processando'
);

CREATE TYPE public.org_role AS ENUM (
    'owner',
    'admin',
    'manager',
    'user'
);

CREATE TYPE public.org_type AS ENUM (
    'cooperativa',
    'prefeitura',
    'associacao'
);

CREATE TYPE public.paa_modality AS ENUM (
    'institucional',
    'estoque',
    'doacao'
);

CREATE TYPE public.pnae_modalidade_ensino AS ENUM (
    'creche',
    'integral',
    'indigena_quilombola',
    'pre_escola',
    'aee',
    'fundamental_medio',
    'eja'
);

CREATE TYPE public.pnae_priority AS ENUM (
    'local',
    'assentado',
    'quilombola',
    'indigena',
    'organico'
);

CREATE TYPE public.pnae_termo_status AS ENUM (
    'rascunho',
    'enviado',
    'aceito',
    'recusado'
);

CREATE FUNCTION public.can_access_file(_bucket text, _name text, _owner text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT CASE WHEN _bucket NOT IN ('product-images','member-photos','cooperative-participation','contracts','payment-proofs','member-documents','cashflow-attachments','pnae-documents') THEN false
  ELSE EXISTS (SELECT 1 FROM user_organizations t WHERE t.user_id::text = _owner AND user_has_org_access(t.organization_id))
    OR CASE _bucket
      WHEN 'contracts' THEN EXISTS (SELECT 1 FROM contracts c WHERE (c.contract_file_path = _name OR starts_with(_name, c.id::text)) AND (user_has_org_access(c.organization_id) OR c.id = get_user_contract(auth.uid())))
      WHEN 'member-documents' THEN EXISTS (SELECT 1 FROM member_documents d WHERE d.file_path = _name AND user_has_org_access(d.organization_id))
        OR EXISTS (SELECT 1 FROM members m WHERE m.id::text = split_part(_name, '/', 1) AND user_has_org_access(m.organization_id))
      WHEN 'cashflow-attachments' THEN EXISTS (SELECT 1 FROM cashflow_attachments a WHERE a.file_path = _name AND user_has_org_access(a.organization_id))
        OR EXISTS (SELECT 1 FROM cash_inflows a WHERE a.receipt_file_path = _name AND user_has_org_access(a.organization_id))
        OR EXISTS (SELECT 1 FROM cash_outflows a WHERE a.payment_file_path = _name AND user_has_org_access(a.organization_id))
      WHEN 'payment-proofs' THEN EXISTS (SELECT 1 FROM cooperative_quota_payments a WHERE a.payment_proof_file_path = _name AND user_has_org_access(a.organization_id))
        OR EXISTS (SELECT 1 FROM member_payments a WHERE a.payment_proof_file_path = _name AND user_has_org_access(a.organization_id))
      WHEN 'pnae-documents' THEN EXISTS (SELECT 1 FROM pnae_cooperativas p WHERE p.id::text = split_part(_name, '/', 1) AND user_has_org_access(p.organization_id))
      ELSE false END END
$$;

CREATE FUNCTION public.can_manage_user_permissions(_target uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT public.is_admin_user() AND EXISTS (
    SELECT 1
    FROM public.user_organizations me
    JOIN public.user_organizations target ON target.organization_id = me.organization_id
    WHERE me.user_id = auth.uid()
      AND me.role IN ('owner', 'admin')
      AND target.user_id = _target
  )
$$;

CREATE FUNCTION public.can_set_role(_target uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  -- Ninguém vira Gestor do Sistema por aqui
  SELECT _role <> 'system_manager' AND (
    (_target = auth.uid() AND EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = _target AND p.is_active AND (p.role = 'admin' AND _role IN ('admin', 'user') OR p.role = 'user' AND _role = 'user')))
    OR shares_org_with(_target, 'admin'))
$$;

CREATE FUNCTION public.catalog_is_open(_org uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (SELECT 1 FROM catalogo_config WHERE organization_id = _org AND ativo)
$$;

CREATE FUNCTION public.client_alert_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE c uuid;
BEGIN
 IF TG_TABLE_NAME='client_menu_items' THEN SELECT contract_id INTO c FROM client_menus WHERE id=COALESCE(NEW.menu_id,OLD.menu_id);
 ELSE c:=COALESCE(NEW.contract_id,OLD.contract_id); END IF;
 IF c IS NOT NULL THEN PERFORM generate_client_alerts(c); END IF;
 RETURN NULL;
END $$;

CREATE FUNCTION public.client_delivery_stock_trigger() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE c uuid;
BEGIN
 IF TG_TABLE_NAME='production_contract_links' THEN SELECT contract_id INTO c FROM contract_products WHERE id=NEW.contract_product_id;
 ELSE c:=NEW.contract_id; END IF;
 PERFORM sync_client_stock(c); RETURN NEW;
END $$;

CREATE FUNCTION public.client_fill_org() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  SELECT organization_id INTO NEW.organization_id FROM contracts WHERE id = NEW.contract_id;
  RETURN NEW;
END $$;

CREATE FUNCTION public.client_notify_delivery() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE c uuid; org uuid; k text; rid text;
BEGIN
 IF TG_TABLE_NAME='client_delivery_requests' THEN
 IF NEW.status NOT IN ('in_route','delivered') OR NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
 c:=NEW.contract_id;k:=CASE WHEN NEW.status='delivered' THEN 'Entrega registrada' ELSE 'Entrega a caminho' END;rid:='request:'||NEW.id||':'||NEW.status;
 ELSE
 IF NEW.origin<>'entrega' THEN RETURN NEW; END IF;c:=NEW.contract_id;k:='Entrega registrada';rid:='receipt:'||NEW.ref_key;
 END IF;
 SELECT organization_id INTO org FROM contracts WHERE id=c;
 INSERT INTO client_notifications(organization_id,contract_id,kind,title,body,dedup_key) VALUES(org,c,'entrega',k,'Confira os produtos e confirme o recebimento na aba Estoque.',rid) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;

CREATE FUNCTION public.client_stock_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE bal numeric; cp_contract uuid;
BEGIN
 SELECT contract_id INTO cp_contract FROM contract_products WHERE id=NEW.contract_product_id FOR UPDATE;
 IF cp_contract IS DISTINCT FROM NEW.contract_id THEN RAISE EXCEPTION 'Produto não pertence ao contrato'; END IF;
 SELECT organization_id INTO NEW.organization_id FROM contracts WHERE id=NEW.contract_id;
 IF NEW.quantity IS NULL OR NEW.quantity::text IN ('NaN','Infinity','-Infinity') OR (NEW.kind IN ('entrada','saida') AND NEW.quantity<=0) THEN RAISE EXCEPTION 'Quantidade inválida'; END IF;
 SELECT COALESCE(SUM(CASE WHEN kind='saida' THEN -quantity ELSE quantity END),0) INTO bal FROM client_stock_movements WHERE contract_id=NEW.contract_id AND contract_product_id=NEW.contract_product_id;
 IF bal+(CASE WHEN NEW.kind='saida' THEN -NEW.quantity ELSE NEW.quantity END)<0 THEN RAISE EXCEPTION 'Estoque insuficiente: saldo %',bal; END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION public.create_stock_from_validated_production() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  -- Only create stock when validation_status changes to 'validated'
  IF NEW.validation_status = 'validated' AND (OLD.validation_status IS NULL OR OLD.validation_status != 'validated') THEN
    INSERT INTO public.stock_items (
      route_production_id,
      product_type,
      quantity,
      unit,
      collection_date,
      member_name,
      quality_grade,
      value_per_unit,
      total_value
    )
    SELECT 
      NEW.id,
      mp.product_type,
      COALESCE(NEW.validated_quantity, NEW.original_quantity),
      mp.unit,
      dr.route_date,
      m.name,
      mp.quality_grade,
      0, -- value_per_unit - to be set later
      0  -- total_value - to be calculated later
    FROM public.member_production mp
    JOIN public.delivery_routes dr ON dr.id = NEW.route_id
    JOIN public.members m ON m.id = mp.member_id
    WHERE mp.id = NEW.production_id;
  END IF;
  
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.dispatch_client_notification() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE tok text; base text;
BEGIN
  SELECT token INTO tok FROM radar_cron_token WHERE id = 1;
  SELECT functions_url INTO base FROM private.app_config WHERE id = 1;
  IF tok IS NOT NULL AND base IS NOT NULL THEN
    PERFORM net.http_post(url := base || '/client-alerts', headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-token', tok),
      body := jsonb_build_object('action', 'dispatch', 'contract_id', NEW.contract_id));
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION public.enforce_external_users_limit() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_count integer;
BEGIN
  IF NEW.is_active THEN
    SELECT count(*) INTO v_count
    FROM public.external_users
    WHERE contract_id = NEW.contract_id
      AND is_active = true
      AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid);
    IF v_count >= 2 THEN
      RAISE EXCEPTION 'Limite de 2 usuários ativos por contrato atingido.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.ensure_single_default_org() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF NEW.is_default THEN
    UPDATE public.user_organizations SET is_default = false WHERE user_id = NEW.user_id AND id <> NEW.id AND is_default;
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION public.generate_client_alerts(_contract uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE p record; bal numeric; minq numeric; planned numeric; avgq numeric; coverage numeric; exp date; today date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; org uuid; debit numeric;
BEGIN
 SELECT organization_id INTO org FROM contracts WHERE id=_contract AND is_active AND delivered_at IS NULL AND (start_date IS NULL OR start_date<=today) AND (end_date IS NULL OR end_date>=today);
 IF org IS NULL THEN RETURN; END IF;
 FOR p IN SELECT * FROM contract_products WHERE contract_id=_contract LOOP
 SELECT COALESCE(SUM(CASE WHEN kind='saida' THEN -quantity ELSE quantity END),0),COALESCE(SUM(CASE WHEN kind='saida' OR (kind='ajuste' AND quantity<0) THEN abs(quantity) ELSE 0 END),0) INTO bal,debit FROM client_stock_movements WHERE contract_id=_contract AND contract_product_id=p.id;
 SELECT min_quantity INTO minq FROM client_stock_settings WHERE contract_id=_contract AND contract_product_id=p.id;
 SELECT COALESCE(SUM(i.qty_per_person*m.people),0) INTO planned FROM client_menu_items i JOIN client_menus m ON m.id=i.menu_id WHERE m.contract_id=_contract AND i.contract_product_id=p.id AND m.status='planejado' AND m.menu_date>=today AND m.menu_date<today+7;
 SELECT COALESCE(SUM(quantity),0)/14 INTO avgq FROM client_stock_movements WHERE contract_id=_contract AND contract_product_id=p.id AND kind='saida' AND origin<>'perda' AND movement_date BETWEEN today-13 AND today;
 coverage:=CASE WHEN planned>0 THEN floor(bal/(planned/7)) WHEN avgq>0 THEN floor(bal/avgq) ELSE NULL END;
 IF COALESCE(minq,0)>0 AND bal<minq THEN
 INSERT INTO client_notifications(organization_id,contract_id,kind,title,body,dedup_key) VALUES(org,_contract,'estoque','Estoque baixo: '||p.product_type,'Saldo '||bal||' '||p.unit||'; mínimo '||minq||' '||p.unit,'min:'||p.id||':'||today) ON CONFLICT DO NOTHING;
 END IF;
 IF coverage<3 THEN
 INSERT INTO client_notifications(organization_id,contract_id,kind,title,body,dedup_key) VALUES(org,_contract,'estoque','Cobertura curta: '||p.product_type,'Estoque para '||coverage||' dias. Consumo previsto na semana: '||planned||' '||p.unit,'coverage:'||p.id||':'||today) ON CONFLICT DO NOTHING;
 END IF;
 SELECT min(expires_on) INTO exp FROM (SELECT expires_on,sum(quantity) OVER(ORDER BY movement_date,created_at,id) running FROM client_stock_movements WHERE contract_id=_contract AND contract_product_id=p.id AND kind='entrada') lots WHERE running>debit AND expires_on IS NOT NULL;
 IF exp<=today+2 THEN
 INSERT INTO client_notifications(organization_id,contract_id,kind,title,body,dedup_key) VALUES(org,_contract,'validade','Validade: '||p.product_type,'Lote com saldo estimado vence em '||to_char(exp,'DD/MM/YYYY')||'. Confira a validade real.','expiry:'||p.id||':'||exp||':'||today) ON CONFLICT DO NOTHING;
 END IF;
 END LOOP;
END $$;

CREATE FUNCTION public.get_api_usage_summary(p_month text, p_org uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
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

CREATE FUNCTION public.get_available_quantity(contract_product_id uuid) RETURNS numeric
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
    total_qty NUMERIC;
    used_qty NUMERIC;
BEGIN
    SELECT quantity, COALESCE(used_quantity, 0)
    INTO total_qty, used_qty
    FROM public.contract_products
    WHERE id = contract_product_id;
    
    RETURN COALESCE(total_qty - used_qty, 0);
END;
$$;

CREATE FUNCTION public.get_current_organization_id() RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT organization_id FROM public.user_organizations WHERE user_id = auth.uid() ORDER BY is_default DESC NULLS LAST, created_at LIMIT 1
$$;

CREATE FUNCTION public.get_master_users_for_system_manager() RETURNS TABLE(user_id uuid, organization_id uuid, role text, created_at timestamp with time zone, profile_name text, profile_email text, profile_is_active boolean, organization_name text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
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
    p.name::text,
    p.email::text,
    p.is_active,
    o.name::text
  FROM public.user_organizations uo
  LEFT JOIN public.profiles p ON p.user_id = uo.user_id
  LEFT JOIN public.organizations o ON o.id = uo.organization_id
  WHERE uo.role IN ('owner','admin')
  ORDER BY o.name, uo.role;
END;
$$;

CREATE FUNCTION public.get_my_client_org_slug() RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT o.slug
  FROM public.external_users eu
  JOIN public.contracts c ON c.id = eu.contract_id
  JOIN public.organizations o ON o.id = c.organization_id
  WHERE eu.user_id = auth.uid()
  ORDER BY eu.is_active DESC, eu.created_at DESC
  LIMIT 1
$$;

CREATE FUNCTION public.get_my_client_stock(_contract_id uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE c uuid:=COALESCE(_contract_id,get_user_contract(auth.uid())); org uuid; result jsonb;
BEGIN
 SELECT organization_id INTO org FROM contracts WHERE id=c;
 IF c IS NULL OR org IS NULL OR (c IS DISTINCT FROM get_user_contract(auth.uid()) AND NOT COALESCE(user_has_org_access(org),false)) THEN RAISE EXCEPTION 'Sem acesso ao contrato'; END IF;
 PERFORM sync_client_stock(c);
 SELECT jsonb_build_object(
 'products',(SELECT COALESCE(jsonb_agg(to_jsonb(p)),'[]') FROM (SELECT cp.*,COALESCE((SELECT SUM(CASE WHEN m.kind='saida' THEN -m.quantity ELSE m.quantity END) FROM client_stock_movements m WHERE m.contract_product_id=cp.id AND m.contract_id=c),0) balance FROM contract_products cp WHERE cp.contract_id=c) p),
 'movements',(SELECT COALESCE(jsonb_agg(to_jsonb(m) ORDER BY m.created_at DESC),'[]') FROM client_stock_movements m WHERE m.contract_id=c),
 'settings',(SELECT COALESCE(jsonb_agg(to_jsonb(s)),'[]') FROM client_stock_settings s WHERE s.contract_id=c),
 'menus',(SELECT COALESCE(jsonb_agg(to_jsonb(m)||jsonb_build_object('items',(SELECT COALESCE(jsonb_agg(to_jsonb(i)),'[]') FROM client_menu_items i WHERE i.menu_id=m.id)) ORDER BY m.menu_date),'[]') FROM client_menus m WHERE m.contract_id=c)
 ) INTO result;
 RETURN result;
END $$;

CREATE FUNCTION public.get_my_contract_deliveries() RETURNS TABLE(id uuid, contract_product_id uuid, product_type text, unit text, linked_quantity numeric, value_per_unit numeric, delivered_at timestamp with time zone, created_at timestamp with time zone, delivery_route_out_id uuid, route_code text, route_date date)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT l.id, l.contract_product_id, cp.product_type::text, cp.unit::text, l.linked_quantity::numeric,
         cp.value_per_unit::numeric, l.delivered_at, l.created_at, l.delivery_route_out_id,
         r.route_code::text, r.route_date::date
  FROM public.production_contract_links l
  JOIN public.contract_products cp ON cp.id = l.contract_product_id
  LEFT JOIN public.delivery_routes_out r ON r.id = l.delivery_route_out_id
  WHERE cp.contract_id = public.get_user_contract(auth.uid())
  ORDER BY COALESCE(l.delivered_at, l.created_at) DESC
$$;

CREATE FUNCTION public.get_org_metrics(p_org uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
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

CREATE FUNCTION public.get_system_metrics() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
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

CREATE FUNCTION public.get_user_contract(_user_id uuid) RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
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
$$;

CREATE FUNCTION public.get_user_contract_producers(_user_id uuid) RETURNS TABLE(member_id uuid)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT DISTINCT cpm.member_id
  FROM public.contract_products cp
  JOIN public.contract_product_members cpm ON cpm.contract_product_id = cp.id
  WHERE cp.contract_id = public.get_user_contract(_user_id)
$$;

CREATE FUNCTION public.guard_user_organizations() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF auth.uid() IS NULL OR is_system_manager() THEN RETURN COALESCE(NEW, OLD); END IF;
  IF TG_OP = 'UPDATE' AND NEW.role = OLD.role AND NEW.user_id = OLD.user_id AND NEW.organization_id = OLD.organization_id THEN RETURN NEW; END IF;
  IF TG_OP <> 'INSERT' AND NOT (has_org_role(OLD.organization_id, 'admin') AND has_org_role(OLD.organization_id, OLD.role)) THEN
    RAISE EXCEPTION 'Sem permissão para alterar este vínculo' USING ERRCODE = '42501';
  END IF;
  IF TG_OP <> 'DELETE' AND NOT (has_org_role(NEW.organization_id, 'admin') AND has_org_role(NEW.organization_id, NEW.role)) THEN
    RAISE EXCEPTION 'Sem permissão para conceder este papel' USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  INSERT INTO public.profiles (user_id, name, email, role)
  VALUES (
    NEW.id, 
    COALESCE(NEW.raw_user_meta_data ->> 'name', 'Usuário'),
    NEW.email,
    CASE 
      WHEN NOT EXISTS (SELECT 1 FROM public.profiles) THEN 'admin'
      ELSE 'user'
    END
  );
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.has_org_role(org_id uuid, required_role public.org_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  -- owner > admin > manager > user (ordem do tipo org_role)
  SELECT EXISTS (SELECT 1 FROM user_organizations WHERE user_id = auth.uid() AND organization_id = org_id AND role <= required_role)
     AND NOT EXISTS (SELECT 1 FROM profiles WHERE user_id = auth.uid() AND NOT is_active)
$$;

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

CREATE FUNCTION public.is_admin_user() RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM public.profiles WHERE user_id = auth.uid() AND role = 'admin' AND is_active);
END $$;

CREATE FUNCTION public.is_staff() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (SELECT 1 FROM user_organizations WHERE user_id = auth.uid() AND user_has_org_access(organization_id))
$$;

CREATE FUNCTION public.is_system_manager() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'system_manager'
  )
$$;

CREATE FUNCTION public.manage_client_inventory(_action text, _payload jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE c uuid:=get_user_contract(auth.uid()); org uuid; p uuid; idv uuid; q numeric; m record; it jsonb; actual numeric;
BEGIN
 IF c IS NULL THEN RAISE EXCEPTION 'Contrato fora de vigência'; END IF;
 SELECT organization_id INTO org FROM contracts WHERE id=c;
 PERFORM 1 FROM contracts WHERE id=c FOR UPDATE;
 IF _action IN ('movement','settings') THEN
 p:=(_payload->>'product_id')::uuid;
 IF NOT EXISTS(SELECT 1 FROM contract_products WHERE id=p AND contract_id=c) THEN RAISE EXCEPTION 'Produto fora do contrato'; END IF;
 END IF;
 IF _action='movement' THEN
 q:=(_payload->>'quantity')::numeric;
 IF _payload->>'kind' NOT IN ('saida','ajuste') OR _payload->>'origin' NOT IN ('manual','perda') THEN RAISE EXCEPTION 'Movimento inválido'; END IF;
 INSERT INTO client_stock_movements(organization_id,contract_id,contract_product_id,kind,origin,quantity,notes,created_by) VALUES(org,c,p,_payload->>'kind',_payload->>'origin',q,left(_payload->>'notes',1000),auth.uid()) RETURNING id INTO idv;
 ELSIF _action='confirm' THEN
 SELECT * INTO m FROM client_stock_movements WHERE id=(_payload->>'id')::uuid AND contract_id=c AND origin='entrega' FOR UPDATE;
 IF m IS NULL THEN RAISE EXCEPTION 'Recebimento não encontrado'; END IF;
 IF m.confirmed_received THEN RETURN m.id; END IF;
 actual:=(_payload->>'quantity')::numeric;
 IF actual IS NULL OR actual<0 OR actual::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Quantidade inválida'; END IF;
 IF actual<>m.quantity THEN INSERT INTO client_stock_movements(organization_id,contract_id,contract_product_id,kind,origin,quantity,ref_key,notes,created_by) VALUES(org,c,m.contract_product_id,'ajuste','manual',actual-m.quantity,'confirm:'||m.id,'Conferência do recebimento',auth.uid()); END IF;
 UPDATE client_stock_movements SET confirmed_received=true,expires_on=NULLIF(_payload->>'expires_on','')::date WHERE id=m.id;
 idv:=m.id;
 ELSIF _action='settings' THEN
 q:=COALESCE((_payload->>'minimum')::numeric,0);
 IF q<0 OR q::text IN ('NaN','Infinity','-Infinity') OR COALESCE((_payload->>'shelf_days')::integer,1)<1 THEN RAISE EXCEPTION 'Configuração inválida'; END IF;
 INSERT INTO client_stock_settings(organization_id,contract_id,contract_product_id,min_quantity,shelf_life_days) VALUES(org,c,p,q,(_payload->>'shelf_days')::integer) ON CONFLICT(contract_id,contract_product_id) DO UPDATE SET min_quantity=EXCLUDED.min_quantity,shelf_life_days=EXCLUDED.shelf_life_days RETURNING id INTO idv;
 ELSIF _action='save_menu' THEN
 IF (_payload->>'people')::integer<1 OR (_payload->>'people')::integer>100000 THEN RAISE EXCEPTION 'Número de pessoas inválido'; END IF;
 IF jsonb_array_length(_payload->'items')<1 OR jsonb_array_length(_payload->'items')>100 THEN RAISE EXCEPTION 'Inclua produtos no cardápio'; END IF;
 idv:=NULLIF(_payload->>'id','')::uuid;
 IF idv IS NOT NULL THEN
 IF NOT EXISTS(SELECT 1 FROM client_menus WHERE id=idv AND contract_id=c AND status='planejado') THEN RAISE EXCEPTION 'Cardápio não pode ser alterado'; END IF;
 DELETE FROM client_menu_items WHERE menu_id=idv;
 UPDATE client_menus SET menu_date=(_payload->>'date')::date,meal=left(_payload->>'meal',100),people=(_payload->>'people')::integer,notes=left(_payload->>'notes',1000) WHERE id=idv;
 ELSE
 INSERT INTO client_menus(organization_id,contract_id,menu_date,meal,people,notes) VALUES(org,c,(_payload->>'date')::date,left(_payload->>'meal',100),(_payload->>'people')::integer,left(_payload->>'notes',1000)) RETURNING id INTO idv;
 END IF;
 FOR it IN SELECT * FROM jsonb_array_elements(_payload->'items') LOOP
 p:=(it->>'product_id')::uuid; q:=(it->>'qty_per_person')::numeric;
 IF NOT EXISTS(SELECT 1 FROM contract_products WHERE id=p AND contract_id=c) OR q IS NULL OR q<=0 OR q::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Item inválido'; END IF;
 INSERT INTO client_menu_items(menu_id,contract_product_id,qty_per_person) VALUES(idv,p,q);
 END LOOP;
 ELSIF _action='delete_menu' THEN
 DELETE FROM client_menus WHERE id=(_payload->>'id')::uuid AND contract_id=c AND status='planejado' RETURNING id INTO idv;
 ELSIF _action='serve' THEN
 PERFORM serve_client_menu((_payload->>'id')::uuid); idv:=(_payload->>'id')::uuid;
 ELSE RAISE EXCEPTION 'Ação inválida'; END IF;
 RETURN idv;
END $$;

CREATE FUNCTION public.notify_contract_product_member_linked() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_org_id uuid;
  v_contract_id uuid;
  v_product text;
BEGIN
  SELECT c.organization_id, cp.contract_id, cp.product_type
  INTO v_org_id, v_contract_id, v_product
  FROM public.contract_products cp
  JOIN public.contracts c ON c.id = cp.contract_id
  WHERE cp.id = NEW.contract_product_id;

  IF v_org_id IS NOT NULL THEN
    PERFORM public.trigger_send_push(
      ARRAY[NEW.member_id], v_org_id,
      'Você foi vinculado a um contrato',
      'Você foi incluído no contrato para fornecer ' || COALESCE(v_product,'um produto') || '.',
      'contract', '/app/contratos',
      jsonb_build_object('contract_id', v_contract_id, 'contract_product_id', NEW.contract_product_id)
    );
  END IF;
  RETURN NEW;
END; $$;

CREATE FUNCTION public.notify_cooperativas_tomada_preco() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  INSERT INTO public.pnae_hub_alertas (cooperativa_id, tipo, titulo, mensagem, referencia_id)
  SELECT v.cooperativa_id, 'tomada_preco', 'Nova tomada de preço', NEW.titulo, NEW.id::text
  FROM public.pnae_cooperativa_prefeitura v WHERE v.prefeitura_id = NEW.prefeitura_id;
  RETURN NEW;
END $$;

CREATE FUNCTION public.notify_cooperative_document_inserted() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE v_ids uuid[];
BEGIN
  SELECT array_agg(id) INTO v_ids FROM public.members
  WHERE organization_id = NEW.organization_id AND status = 'active';
  IF v_ids IS NOT NULL THEN
    PERFORM public.trigger_send_push(
      v_ids, NEW.organization_id,
      'Novo documento da cooperativa',
      COALESCE(NEW.title, 'Um novo documento foi publicado.'),
      'document', '/app/documentos',
      jsonb_build_object('document_id', NEW.id)
    );
  END IF;
  RETURN NEW;
END; $$;

CREATE FUNCTION public.notify_purchase_campaign_open() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE v_ids uuid[];
BEGIN
  IF NEW.status = 'aberta' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'aberta') THEN
    SELECT array_agg(id) INTO v_ids FROM public.members
    WHERE organization_id = NEW.organization_id AND status = 'active';
    IF v_ids IS NOT NULL THEN
      PERFORM public.trigger_send_push(
        v_ids, NEW.organization_id,
        'Nova compra coletiva: ' || NEW.name,
        COALESCE(NEW.description, 'Nova campanha aberta para adesão. Confira no app!'),
        'campaign', '/app/compras',
        jsonb_build_object('campaign_id', NEW.id)
      );
    END IF;
  END IF;
  RETURN NEW;
END; $$;

CREATE FUNCTION public.notify_route_production_validated() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_member_id uuid;
  v_org_id uuid;
  v_product text;
BEGIN
  IF NEW.validation_status = 'validated' AND (OLD.validation_status IS NULL OR OLD.validation_status <> 'validated') THEN
    SELECT mp.member_id, mp.organization_id, mp.product_type
    INTO v_member_id, v_org_id, v_product
    FROM public.member_production mp
    WHERE mp.id = NEW.production_id;

    IF v_member_id IS NOT NULL THEN
      PERFORM public.trigger_send_push(
        ARRAY[v_member_id], v_org_id,
        'Produção validada',
        'Sua produção de ' || COALESCE(v_product,'') || ' foi validada pela cooperativa.',
        'production', '/app/producoes',
        jsonb_build_object('route_production_id', NEW.id, 'production_id', NEW.production_id)
      );
    END IF;
  END IF;
  RETURN NEW;
END; $$;

CREATE FUNCTION public.protect_organization_critical_fields() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF public.is_system_manager() THEN
    RETURN NEW;
  END IF;
  IF NEW.slug IS DISTINCT FROM OLD.slug THEN
    RAISE EXCEPTION 'Apenas o Gestor do Sistema pode alterar o slug da organização.';
  END IF;
  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Apenas o Gestor do Sistema pode alterar o status da organização.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.serve_client_menu(_menu_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE m record; it record; c uuid := get_user_contract(auth.uid());
BEGIN
  SELECT * INTO m FROM client_menus WHERE id = _menu_id FOR UPDATE;
  IF m IS NULL OR c IS NULL OR m.contract_id <> c THEN RAISE EXCEPTION 'Cardápio não encontrado'; END IF;
  IF m.status = 'servido' THEN RETURN; END IF;
  FOR it IN SELECT contract_product_id, SUM(qty_per_person) q FROM client_menu_items WHERE menu_id = _menu_id GROUP BY 1 LOOP
    INSERT INTO client_stock_movements(contract_id, contract_product_id, kind, origin, quantity, ref_key, movement_date, created_by)
    VALUES (m.contract_id, it.contract_product_id, 'saida', 'cardapio', round(it.q * m.people, 3), 'menu:'||_menu_id, m.menu_date, auth.uid());
  END LOOP;
  UPDATE client_menus SET status = 'servido' WHERE id = _menu_id;
END $$;

CREATE FUNCTION public.shares_org_with(_target uuid, _min_role public.org_role DEFAULT 'user'::public.org_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (SELECT 1 FROM user_organizations t WHERE t.user_id = _target AND has_org_role(t.organization_id, _min_role))
      OR EXISTS (SELECT 1 FROM external_users e JOIN contracts c ON c.id = e.contract_id WHERE e.user_id = _target AND has_org_role(c.organization_id, _min_role))
$$;

CREATE FUNCTION public.sync_admin_profile() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  UPDATE profiles SET role = 'admin' WHERE user_id = NEW.user_id AND role = 'user';
  RETURN NEW;
END $$;

CREATE FUNCTION public.sync_client_stock(_contract uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
 INSERT INTO client_stock_movements(contract_id,contract_product_id,kind,origin,quantity,ref_key,movement_date,expires_on,confirmed_received)
 SELECT cp.contract_id,l.contract_product_id,'entrada','entrega',l.linked_quantity,'link:'||l.id,
 (l.delivered_at AT TIME ZONE 'America/Sao_Paulo')::date,
 CASE WHEN s.shelf_life_days IS NOT NULL THEN (l.delivered_at AT TIME ZONE 'America/Sao_Paulo')::date+s.shelf_life_days END,false
 FROM production_contract_links l JOIN contract_products cp ON cp.id=l.contract_product_id
 LEFT JOIN client_stock_settings s ON s.contract_product_id=cp.id AND s.contract_id=cp.contract_id
 WHERE cp.contract_id=_contract AND l.delivered_at IS NOT NULL AND l.linked_quantity>0
 AND NOT EXISTS(SELECT 1 FROM client_delivery_requests r JOIN client_delivery_request_items i ON i.request_id=r.id JOIN client_stock_movements sm ON sm.ref_key='request-item:'||i.id AND sm.contract_id=r.contract_id WHERE r.contract_id=_contract AND r.delivery_route_out_id=l.delivery_route_out_id AND i.contract_product_id=l.contract_product_id)
 ORDER BY cp.id ON CONFLICT DO NOTHING;
 INSERT INTO client_stock_movements(contract_id,contract_product_id,kind,origin,quantity,ref_key,movement_date,expires_on,confirmed_received)
 SELECT r.contract_id,i.contract_product_id,'entrada','entrega',i.quantity,'request-item:'||i.id,
 (r.updated_at AT TIME ZONE 'America/Sao_Paulo')::date,
 CASE WHEN s.shelf_life_days IS NOT NULL THEN (r.updated_at AT TIME ZONE 'America/Sao_Paulo')::date+s.shelf_life_days END,false
 FROM client_delivery_requests r JOIN client_delivery_request_items i ON i.request_id=r.id
 LEFT JOIN client_stock_settings s ON s.contract_product_id=i.contract_product_id AND s.contract_id=r.contract_id
 WHERE r.contract_id=_contract AND r.status='delivered' AND i.quantity>0
 AND NOT EXISTS(SELECT 1 FROM production_contract_links l JOIN contract_products cp ON cp.id=l.contract_product_id WHERE cp.contract_id=r.contract_id AND l.delivered_at IS NOT NULL AND l.delivery_route_out_id=r.delivery_route_out_id AND l.contract_product_id=i.contract_product_id)
 ORDER BY i.contract_product_id ON CONFLICT DO NOTHING;
END $$;

CREATE FUNCTION public.system_manager_exists() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'system_manager')
$$;

CREATE FUNCTION public.trigger_send_push(p_member_ids uuid[], p_organization_id uuid, p_title text, p_body text, p_type text, p_link text DEFAULT NULL::text, p_data jsonb DEFAULT '{}'::jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'extensions'
    AS $$
DECLARE cfg private.app_config;
BEGIN
  SELECT * INTO cfg FROM private.app_config WHERE id = 1;
  IF cfg.functions_url IS NULL THEN RETURN; END IF;
  PERFORM net.http_post(
    url := cfg.functions_url || '/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', cfg.push_secret),
    body := jsonb_build_object('system', true, 'member_ids', p_member_ids, 'organization_id', p_organization_id,
      'title', p_title, 'body', p_body, 'type', p_type, 'link', p_link, 'data', p_data));
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'trigger_send_push falhou: %', SQLERRM;
END $$;

CREATE FUNCTION public.update_category_references() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  -- Update store_products table category when product category changes
  UPDATE store_products sp
  SET category = NEW.category
  FROM products p
  WHERE sp.name = p.name AND p.id = NEW.id;
  
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.update_contract_product_usage() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE public.contract_products
        SET used_quantity = used_quantity + NEW.linked_quantity
        WHERE id = NEW.contract_product_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE public.contract_products
        SET used_quantity = used_quantity - OLD.linked_quantity
        WHERE id = OLD.contract_product_id;
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        UPDATE public.contract_products
        SET used_quantity = used_quantity - OLD.linked_quantity + NEW.linked_quantity
        WHERE id = NEW.contract_product_id;
        RETURN NEW;
    END IF;
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.update_product_references() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  -- Update member_production table
  UPDATE member_production
  SET product_type = NEW.name
  WHERE product_type = OLD.name;
  
  -- Update contract_products table
  UPDATE contract_products
  SET product_type = NEW.name
  WHERE product_type = OLD.name;
  
  -- Update crops table
  UPDATE crops
  SET product_type = NEW.name
  WHERE product_type = OLD.name;
  
  -- Update stock_items table
  UPDATE stock_items
  SET product_type = NEW.name
  WHERE product_type = OLD.name;
  
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.update_stock_after_movement() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Update stock based on movement type
    IF NEW.movement_type = 'in' THEN
      UPDATE public.store_products 
      SET current_stock = current_stock + NEW.quantity
      WHERE id = NEW.product_id;
    ELSIF NEW.movement_type = 'out' THEN
      UPDATE public.store_products 
      SET current_stock = current_stock - NEW.quantity
      WHERE id = NEW.product_id;
    ELSIF NEW.movement_type = 'adjustment' THEN
      UPDATE public.store_products 
      SET current_stock = NEW.quantity
      WHERE id = NEW.product_id;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    -- Reverse the stock movement
    IF OLD.movement_type = 'in' THEN
      UPDATE public.store_products 
      SET current_stock = current_stock - OLD.quantity
      WHERE id = OLD.product_id;
    ELSIF OLD.movement_type = 'out' THEN
      UPDATE public.store_products 
      SET current_stock = current_stock + OLD.quantity
      WHERE id = OLD.product_id;
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.user_has_org_access(org_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (SELECT 1 FROM user_organizations WHERE user_id = auth.uid() AND organization_id = org_id)
     AND NOT EXISTS (SELECT 1 FROM profiles WHERE user_id = auth.uid() AND NOT is_active)
$$;

CREATE FUNCTION public.validate_organization_slug() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $_$
BEGIN
  IF NEW.slug IS NOT NULL THEN
    NEW.slug := lower(trim(NEW.slug));
    IF NEW.slug !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' THEN
      RAISE EXCEPTION 'Slug inválido: use 3-40 caracteres, apenas letras minúsculas, números e hífens (não pode começar/terminar com hífen).';
    END IF;
  END IF;
  RETURN NEW;
END;
$_$;

CREATE FUNCTION public.validate_purchase_campaign_dates() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN
  IF NEW.ends_at < NEW.starts_at THEN
    RAISE EXCEPTION 'A data de término deve ser maior ou igual à data de início.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TABLE private.app_config (
    id integer DEFAULT 1 NOT NULL,
    functions_url text,
    push_secret text DEFAULT encode(extensions.gen_random_bytes(32), 'hex'::text) NOT NULL,
    CONSTRAINT app_config_id_check CHECK ((id = 1))
);

CREATE TABLE public.accounts_payable (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    bank_account_id uuid,
    supplier character varying NOT NULL,
    description text NOT NULL,
    amount numeric NOT NULL,
    due_date date NOT NULL,
    payment_date date,
    payment_method character varying,
    document_number character varying,
    notes text,
    status character varying DEFAULT 'pending'::character varying NOT NULL,
    integrated_to_cashflow boolean DEFAULT false NOT NULL,
    cashflow_integration_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    project_id uuid
);

CREATE TABLE public.accounts_receivable (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    bank_account_id uuid,
    customer character varying NOT NULL,
    description text NOT NULL,
    amount numeric NOT NULL,
    due_date date NOT NULL,
    receipt_date date,
    payment_method character varying,
    document_number character varying,
    notes text,
    status character varying DEFAULT 'pending'::character varying NOT NULL,
    integrated_to_cashflow boolean DEFAULT false NOT NULL,
    cashflow_integration_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    project_id uuid
);

CREATE TABLE public.api_usage_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    service text NOT NULL,
    action text,
    quantity integer DEFAULT 1 NOT NULL,
    success boolean DEFAULT true NOT NULL,
    error text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.bank_accounts (
    account_holder text NOT NULL,
    account_number text NOT NULL,
    account_purpose text NOT NULL,
    agency text NOT NULL,
    bank_name text NOT NULL,
    bank_number text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    project_id uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.bank_reconciliation (
    bank_account_id uuid,
    bank_amount numeric NOT NULL,
    bank_description text,
    bank_statement_date date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    notes text,
    reconciliation_status text DEFAULT 'pending'::text NOT NULL,
    system_transaction_id uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.campanhas_disparo (
    created_at timestamp with time zone DEFAULT now(),
    enviados integer,
    erros integer,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    intervalo_segundos integer,
    mensagem text NOT NULL,
    nome text NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    status text DEFAULT 'pendente'::text,
    tipo_destinatario text,
    total_destinatarios integer
);

CREATE TABLE public.cash_inflows (
    amount numeric NOT NULL,
    bank_account_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    description text NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    organization_ref_id uuid,
    origin text NOT NULL,
    payment_method text NOT NULL,
    project_id uuid,
    receipt_date date NOT NULL,
    receipt_file_path text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    revenue_type_id uuid
);

CREATE TABLE public.cash_outflows (
    amount numeric NOT NULL,
    bank_account_id uuid,
    beneficiary text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    description text NOT NULL,
    destination text NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    organization_ref_id uuid,
    payment_date date NOT NULL,
    payment_file_path text,
    payment_method text NOT NULL,
    project_id uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    expense_type_id uuid
);

CREATE TABLE public.cashflow_attachments (
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    file_name text NOT NULL,
    file_path text NOT NULL,
    file_size integer,
    file_type text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    inflow_id uuid,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    outflow_id uuid
);

CREATE TABLE public.catalogo_config (
    ativo boolean DEFAULT true NOT NULL,
    cor_primaria text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    descricao text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    logo_url text,
    modo_compra text DEFAULT 'whatsapp'::text NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    rodape_cnpj text,
    rodape_email text,
    rodape_endereco text,
    rodape_nome text,
    titulo_personalizado text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    whatsapp_numero text
);

CREATE TABLE public.chatbot_agents (
    agent_type text DEFAULT 'comercial'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    is_active boolean DEFAULT true,
    max_tokens integer,
    model text,
    name text,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    system_prompt text DEFAULT ''::text NOT NULL,
    temperature numeric,
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.client_delivery_request_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    request_id uuid NOT NULL,
    contract_product_id uuid,
    product_type text NOT NULL,
    quantity numeric NOT NULL,
    unit text DEFAULT 'kg'::text NOT NULL,
    value_per_unit numeric DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.client_delivery_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    contract_id uuid NOT NULL,
    requested_by uuid,
    delivery_point_id uuid,
    requested_date date NOT NULL,
    status text DEFAULT 'requested'::text NOT NULL,
    notes text,
    review_notes text,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    delivery_route_out_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.client_menu_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    menu_id uuid NOT NULL,
    contract_product_id uuid NOT NULL,
    qty_per_person numeric NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT client_menu_items_qty_per_person_check CHECK ((qty_per_person > (0)::numeric))
);

CREATE TABLE public.client_menus (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    contract_id uuid NOT NULL,
    menu_date date NOT NULL,
    meal text DEFAULT 'Almoço'::text NOT NULL,
    people integer DEFAULT 1 NOT NULL,
    status text DEFAULT 'planejado'::text NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT client_menus_people_check CHECK ((people > 0)),
    CONSTRAINT client_menus_status_check CHECK ((status = ANY (ARRAY['planejado'::text, 'servido'::text])))
);

CREATE TABLE public.client_notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    contract_id uuid NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    link text,
    dedup_key text,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    push_sent_at timestamp with time zone
);

CREATE TABLE public.client_push_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid DEFAULT auth.uid() NOT NULL,
    contract_id uuid NOT NULL,
    token text NOT NULL,
    user_agent text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.client_stock_movements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    contract_id uuid NOT NULL,
    contract_product_id uuid NOT NULL,
    kind text NOT NULL,
    origin text DEFAULT 'manual'::text NOT NULL,
    quantity numeric NOT NULL,
    ref_key text,
    movement_date date DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo'::text))::date NOT NULL,
    expires_on date,
    notes text,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    confirmed_received boolean DEFAULT true NOT NULL,
    CONSTRAINT client_stock_movements_kind_check CHECK ((kind = ANY (ARRAY['entrada'::text, 'saida'::text, 'ajuste'::text]))),
    CONSTRAINT client_stock_movements_origin_check CHECK ((origin = ANY (ARRAY['entrega'::text, 'cardapio'::text, 'manual'::text, 'perda'::text])))
);

CREATE TABLE public.client_stock_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    contract_id uuid NOT NULL,
    contract_product_id uuid NOT NULL,
    min_quantity numeric DEFAULT 0 NOT NULL,
    shelf_life_days integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.communities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying NOT NULL,
    city character varying,
    state character varying,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.contract_product_members (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    contract_product_id uuid NOT NULL,
    member_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.contract_products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    contract_id uuid NOT NULL,
    product_type character varying NOT NULL,
    quantity numeric NOT NULL,
    unit character varying DEFAULT 'kg'::character varying NOT NULL,
    value_per_unit numeric NOT NULL,
    total_value numeric GENERATED ALWAYS AS ((quantity * value_per_unit)) STORED,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    used_quantity numeric DEFAULT 0 NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.contracts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying NOT NULL,
    type character varying NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    contract_file_path text,
    start_date date,
    end_date date,
    total_value numeric(10,2),
    organization_id uuid DEFAULT public.get_current_organization_id(),
    delivered_at timestamp with time zone
);

COMMENT ON COLUMN public.contracts.contract_file_path IS 'Caminho do arquivo do contrato anexado';

COMMENT ON COLUMN public.contracts.start_date IS 'Data de início do contrato';

COMMENT ON COLUMN public.contracts.end_date IS 'Data de término do contrato';

COMMENT ON COLUMN public.contracts.total_value IS 'Valor total do contrato';

CREATE TABLE public.conversas_whatsapp (
    contato_foto_url text,
    contato_nome text,
    contato_telefone text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    instance_type text DEFAULT 'comercial'::text NOT NULL,
    nao_lidas integer DEFAULT 0,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    status text DEFAULT 'open'::text,
    ultima_mensagem text,
    ultima_mensagem_at timestamp with time zone,
    bot_enabled boolean DEFAULT true NOT NULL
);

CREATE TABLE public.cooperative_documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    document_type public.cooperative_document_type NOT NULL,
    custom_type_label text,
    name text NOT NULL,
    document_number text,
    issuer text,
    issue_date date,
    expiry_date date,
    file_path text,
    file_name text,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.cooperative_participation (
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    payment_date date,
    payment_proof_path text,
    quota_value numeric,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    payment_proof_file_path text,
    total_installments integer DEFAULT 1,
    installment_type character varying DEFAULT 'single'::character varying,
    payment_start_date date
);

CREATE TABLE public.cooperative_quota_payments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    cooperative_participation_id uuid NOT NULL,
    installment_number integer NOT NULL,
    amount numeric NOT NULL,
    due_date date NOT NULL,
    payment_date date,
    payment_method character varying,
    payment_proof_file_path text,
    status character varying DEFAULT 'pending'::character varying NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    cash_inflow_id uuid,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.crm_leads (
    cep text,
    cidade text,
    cnpj text,
    convertido boolean DEFAULT false,
    convertido_em timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    email text,
    empresa_contato text,
    endereco jsonb,
    estado text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    latitude double precision,
    longitude double precision,
    nome text NOT NULL,
    notas text,
    observacoes text,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    origem text,
    prioridade public.lead_prioridade DEFAULT 'media'::public.lead_prioridade NOT NULL,
    status public.lead_status DEFAULT 'novo'::public.lead_status NOT NULL,
    telefone text,
    updated_at timestamp with time zone DEFAULT now(),
    whatsapp text,
    score integer,
    porte text,
    potencial_mensal numeric,
    produtos_sugeridos text[],
    motivo_ia text,
    mensagem_ia text,
    categoria text,
    website text,
    avaliacao numeric,
    campanha_id uuid,
    triado_em timestamp with time zone
);

CREATE TABLE public.crops (
    area_unit text DEFAULT 'hectares'::text,
    available_quantity numeric,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    cultivation_area numeric,
    harvest_forecast_date date,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    notes text,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    planting_date date,
    product_type text NOT NULL,
    quantity_unit text DEFAULT 'kg'::text NOT NULL,
    species_name text NOT NULL,
    status text DEFAULT 'planted'::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.delivery_points (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    contract_id uuid NOT NULL,
    name character varying NOT NULL,
    address text NOT NULL,
    city character varying,
    state character varying,
    zip_code character varying,
    contact_person character varying,
    contact_phone character varying,
    contact_email character varying,
    delivery_instructions text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.delivery_route_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    delivery_route_id uuid NOT NULL,
    stock_item_id uuid NOT NULL,
    quantity numeric NOT NULL,
    delivery_point character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.delivery_routes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    route_name character varying NOT NULL,
    driver_id uuid,
    vehicle_id uuid,
    route_date date NOT NULL,
    status character varying DEFAULT 'planned'::character varying NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    origin_center_id uuid,
    destination_center_id uuid
);

CREATE TABLE public.delivery_routes_out (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    route_code character varying NOT NULL,
    route_date date NOT NULL,
    driver_id uuid,
    vehicle_id uuid,
    delivery_points text[] NOT NULL,
    status character varying DEFAULT 'planned'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    notes text,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    origin_center_id uuid,
    destination_center_id uuid
);

CREATE TABLE public.disparo_mensagens (
    campanha_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    destinatario_nome text,
    destinatario_telefone text NOT NULL,
    enviado_at timestamp with time zone,
    erro_detalhe text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    mensagem text NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    status text DEFAULT 'pendente'::text
);

CREATE TABLE public.distribution_centers (
    address text,
    city text,
    contact_person text,
    contact_phone text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    latitude double precision,
    longitude double precision,
    name text NOT NULL,
    notes text,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    state text,
    type text DEFAULT 'warehouse'::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    zip_code text
);

CREATE TABLE public.drivers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying NOT NULL,
    license_number character varying,
    phone character varying,
    email character varying,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.expense_types (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.external_users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    contract_id uuid NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.government_entities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying NOT NULL,
    cnpj character varying NOT NULL,
    entity_type character varying NOT NULL,
    contact_person character varying,
    contact_email character varying,
    contact_phone character varying,
    address text,
    city character varying,
    state character varying,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.id_card_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    layout_variant text DEFAULT 'classic'::text NOT NULL,
    logo_position text DEFAULT 'bottom_right'::text NOT NULL,
    color_primary text DEFAULT '#38761D'::text NOT NULL,
    color_secondary text DEFAULT '#7E57A4'::text NOT NULL,
    color_light_bg text DEFAULT '#E8F5E1'::text NOT NULL,
    color_label text DEFAULT '#B4DCAA'::text NOT NULL,
    color_text_on_primary text DEFAULT '#FFFFFF'::text NOT NULL,
    color_text_on_white text DEFAULT '#333333'::text NOT NULL,
    validity_months integer DEFAULT 12 NOT NULL,
    show_barcode boolean DEFAULT true NOT NULL,
    show_signatures boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.land_information (
    area_unit text DEFAULT 'hectares'::text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    cultivated_area numeric,
    economic_activity text,
    geographical_coordinates text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    land_owner_caf_cpf text,
    land_regularization_certificate text,
    location_area text,
    member_id uuid NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    possession_type text,
    productive_area numeric,
    property_location text,
    property_name text,
    property_registration_number text,
    property_sketch text,
    total_area numeric,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.lead_interacoes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    lead_id uuid NOT NULL,
    tipo text DEFAULT 'nota'::text NOT NULL,
    descricao text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.lead_mensagens_enviadas (
    enviada_em timestamp with time zone DEFAULT now(),
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    lead_id uuid NOT NULL,
    mensagem_texto text,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    texto_id uuid
);

CREATE TABLE public.marketplace_contracts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    contract_id uuid NOT NULL,
    government_entity_id uuid NOT NULL,
    total_amount numeric NOT NULL,
    program_type character varying NOT NULL,
    generated_at timestamp with time zone DEFAULT now() NOT NULL,
    status character varying DEFAULT 'active'::character varying NOT NULL,
    notes text
);

CREATE TABLE public.marketplace_offers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    production_id uuid NOT NULL,
    title character varying NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    featured boolean DEFAULT false NOT NULL,
    max_quantity_per_entity numeric,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.member_cashflow_entries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    kind text NOT NULL,
    amount numeric DEFAULT 0 NOT NULL,
    entry_date date DEFAULT CURRENT_DATE NOT NULL,
    category text,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    product_type text
);

CREATE TABLE public.member_dependents (
    birth_date date,
    cpf text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    name text NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    relationship text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.member_documents (
    document_name text NOT NULL,
    document_type text NOT NULL,
    file_path text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    status text DEFAULT 'pendente'::text NOT NULL,
    notes text,
    uploaded_by_member boolean DEFAULT false NOT NULL,
    CONSTRAINT member_documents_status_check CHECK ((status = ANY (ARRAY['pendente'::text, 'enviado'::text, 'aprovado'::text])))
);

CREATE TABLE public.member_notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    member_id uuid NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    type text DEFAULT 'manual'::text NOT NULL,
    link text,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT member_notifications_type_check CHECK ((type = ANY (ARRAY['campaign'::text, 'production'::text, 'document'::text, 'contract'::text, 'manual'::text, 'system'::text])))
);

CREATE TABLE public.member_organizations (
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    description text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.member_payments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    route_id uuid NOT NULL,
    production_id uuid NOT NULL,
    member_id uuid NOT NULL,
    predicted_payment_date date NOT NULL,
    confirmed_payment_date date,
    base_value numeric NOT NULL,
    logistics_cost numeric NOT NULL,
    cooperative_margin numeric NOT NULL,
    final_value numeric NOT NULL,
    unit_price numeric NOT NULL,
    logistics_percentage numeric NOT NULL,
    cooperative_margin_percentage numeric NOT NULL,
    payment_proof_file_path text,
    status character varying DEFAULT 'pending'::character varying NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.member_production (
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    notes text,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    product_type text NOT NULL,
    production_date date NOT NULL,
    quality_grade text,
    quantity numeric NOT NULL,
    unit text DEFAULT 'kg'::text NOT NULL,
    available_until date,
    status character varying DEFAULT 'pending'::character varying NOT NULL,
    acceptance_deadline date,
    government_program public.government_program_type DEFAULT 'PAA'::public.government_program_type,
    paa_modality public.paa_modality DEFAULT 'institucional'::public.paa_modality,
    pnae_priorities public.pnae_priority[] DEFAULT '{}'::public.pnae_priority[],
    is_organic boolean DEFAULT false,
    dap_number character varying,
    organic_certification character varying
);

COMMENT ON COLUMN public.member_production.available_until IS 'Data limite para disponibilidade do produto';

COMMENT ON COLUMN public.member_production.status IS 'Status da produção: pending, accepted, rejected, in_transit, delivered';

CREATE TABLE public.member_production_plan (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    product_type text NOT NULL,
    year integer NOT NULL,
    month integer NOT NULL,
    estimated_quantity numeric DEFAULT 0 NOT NULL,
    unit text,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT member_production_plan_month_check CHECK (((month >= 1) AND (month <= 12)))
);

CREATE TABLE public.member_profile_updates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    status text DEFAULT 'pendente'::text NOT NULL,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    review_notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.member_push_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    token text NOT NULL,
    user_agent text,
    last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.member_spouses (
    birth_date date,
    cpf text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    mother_name text,
    name text,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    phone text,
    rg text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.members (
    address text,
    birth_date date,
    city text,
    cpf text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    email text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    latitude double precision,
    longitude double precision,
    marital_status text,
    member_type text DEFAULT 'cooperado'::text NOT NULL,
    mother_name text,
    name text NOT NULL,
    neighborhood text,
    number text,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    organization_ref_id uuid,
    phone text,
    photo_url text,
    registration_date date DEFAULT CURRENT_DATE NOT NULL,
    registration_number integer,
    rg text,
    state text,
    status text DEFAULT 'active'::text NOT NULL,
    street text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    whatsapp text NOT NULL,
    work_regime text,
    zip_code text,
    caf_dap_number character varying,
    community_id uuid,
    project_id uuid,
    is_member boolean DEFAULT true,
    bank_name character varying,
    bank_code character varying,
    branch character varying,
    account_number character varying,
    account_type character varying,
    account_holder_name character varying,
    pix_key character varying,
    pix_key_type character varying,
    member_since date,
    app_password_hash text,
    app_password_set_at timestamp with time zone,
    app_last_login_at timestamp with time zone,
    signature_url text,
    caf_valid_until date
);

COMMENT ON COLUMN public.members.caf_valid_until IS 'Data de validade da CAF/DAP';

CREATE TABLE public.nfe_destinatarios (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    nome text NOT NULL,
    documento_tipo text DEFAULT 'cnpj'::text NOT NULL,
    documento text,
    ie text,
    indicador_ie text DEFAULT '9'::text,
    telefone text,
    email text,
    logradouro text,
    numero text,
    complemento text,
    bairro text,
    municipio text,
    codigo_municipio text,
    uf text,
    cep text,
    observacoes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.nfe_document_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nfe_document_id uuid NOT NULL,
    product_id uuid,
    store_product_id uuid,
    codigo text NOT NULL,
    descricao text NOT NULL,
    ncm text DEFAULT '99999999'::text NOT NULL,
    cfop text DEFAULT '5102'::text NOT NULL,
    unidade text DEFAULT 'UN'::text NOT NULL,
    quantidade numeric(12,3) DEFAULT 1 NOT NULL,
    valor_unitario numeric(12,2) DEFAULT 0 NOT NULL,
    valor_total numeric(12,2) DEFAULT 0 NOT NULL,
    impostos jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.nfe_documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    status public.nfe_status DEFAULT 'rascunho'::public.nfe_status NOT NULL,
    numero integer,
    serie text DEFAULT '1'::text NOT NULL,
    chave_acesso text,
    protocolo text,
    natureza_operacao text DEFAULT 'Venda de produtos'::text NOT NULL,
    data_emissao timestamp with time zone DEFAULT now() NOT NULL,
    data_saida timestamp with time zone,
    tipo_operacao public.nfe_operation_type DEFAULT 'saida'::public.nfe_operation_type NOT NULL,
    finalidade public.nfe_purpose DEFAULT 'normal'::public.nfe_purpose NOT NULL,
    destinatario jsonb DEFAULT '{}'::jsonb NOT NULL,
    total_value numeric(12,2) DEFAULT 0 NOT NULL,
    icms_total numeric(12,2) DEFAULT 0,
    pis_total numeric(12,2) DEFAULT 0,
    cofins_total numeric(12,2) DEFAULT 0,
    ipi_total numeric(12,2) DEFAULT 0,
    provider text DEFAULT 'focus_nfe'::text NOT NULL,
    provider_request_id text,
    provider_response jsonb DEFAULT '{}'::jsonb,
    source_type public.nfe_source_type,
    source_id uuid,
    xml_url text,
    danfe_url text,
    cancellation_reason text,
    cancelamento_protocolo text,
    observacoes_fiscais text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    tipo_documento_fiscal text DEFAULT 'nfe'::text NOT NULL,
    modelo integer DEFAULT 55 NOT NULL,
    provider_invoice_id text,
    pdf_url text,
    cstat text,
    xmotivo text,
    correcao_texto text,
    correcao_enviada_em timestamp with time zone,
    ambiente_fiscal text
);

COMMENT ON COLUMN public.nfe_documents.ambiente_fiscal IS 'Ambiente efetivo retornado pelo provedor para o documento';

CREATE TABLE public.nfe_webhook_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid,
    provider text NOT NULL,
    event_type text NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    processed_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.notification_campaigns (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    link text,
    audience text DEFAULT 'all'::text NOT NULL,
    audience_filter jsonb DEFAULT '{}'::jsonb NOT NULL,
    sent_count integer DEFAULT 0 NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT notification_campaigns_audience_check CHECK ((audience = ANY (ARRAY['all'::text, 'community'::text, 'members'::text])))
);

CREATE TABLE public.organization_api_limits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    service text NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    monthly_limit integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT organization_api_limits_service_check CHECK ((service = ANY (ARRAY['deepseek'::text, 'linkfy'::text, 'uazapi'::text, 'notaas'::text, 'app_cooperado'::text])))
);

CREATE TABLE public.organization_nfe_configs (
    organization_id uuid NOT NULL,
    cnpj text NOT NULL,
    ie text,
    razao_social text NOT NULL,
    nome_fantasia text,
    endereco text,
    numero text,
    bairro text,
    municipio text,
    uf text,
    cep text,
    certificado_base64 text,
    certificado_senha text,
    ambiente text DEFAULT 'homologacao'::text NOT NULL,
    provider text DEFAULT 'notaas'::text NOT NULL,
    provider_config jsonb DEFAULT '{}'::jsonb,
    serie text DEFAULT '1'::text NOT NULL,
    ultima_nfe_numero integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    crt text DEFAULT '1'::text NOT NULL,
    serie_nfce text DEFAULT '1'::text NOT NULL,
    nfce_csc_id text,
    nfce_csc_token text,
    cfop_padrao text DEFAULT '5102'::text NOT NULL,
    cst_padrao text,
    csosn_padrao text DEFAULT '102'::text,
    nfse_codigo_servico text,
    nfse_codigo_municipal text,
    nfse_aliquota_iss numeric DEFAULT 0 NOT NULL,
    nfse_iss_retido boolean DEFAULT false NOT NULL,
    cst_ibscbs_padrao text DEFAULT '000'::text,
    cclasstrib_padrao text DEFAULT '000001'::text,
    aliquota_ibs_estadual numeric DEFAULT 0.1,
    aliquota_ibs_municipal numeric DEFAULT 0,
    aliquota_cbs numeric DEFAULT 0.9,
    proximo_numero_nfe integer,
    proximo_numero_nfce integer,
    proximo_numero_nfe_homologacao integer,
    sequencia_nfe_bloqueada boolean DEFAULT false NOT NULL,
    sequencia_nfe_motivo text,
    sequencia_nfe_verificada_em timestamp with time zone,
    ambiente_provedor text,
    ambiente_provedor_verificado_em timestamp with time zone,
    sequencia_nfe_desbloqueada_por uuid,
    sequencia_nfe_desbloqueada_em timestamp with time zone,
    sequencia_nfe_serie_confirmada text,
    sequencia_nfe_proximo_numero_confirmado integer,
    sequencia_nfe_numero_observado integer,
    sequencia_nfe_serie_observada text,
    sequencia_nfe_chave_conflitante text,
    sequencia_nfe_observada_em timestamp with time zone,
    sequencia_nfce_bloqueada boolean DEFAULT false NOT NULL,
    sequencia_nfce_motivo text,
    sequencia_nfce_numero_observado integer,
    sequencia_nfce_serie_observada text,
    sequencia_nfce_chave_conflitante text,
    sequencia_nfce_observada_em timestamp with time zone
);

COMMENT ON COLUMN public.organization_nfe_configs.proximo_numero_nfe IS 'Piso local da próxima NF-e no ambiente de produção.';

COMMENT ON COLUMN public.organization_nfe_configs.proximo_numero_nfe_homologacao IS 'Piso local da próxima NF-e no ambiente de homologação.';

COMMENT ON COLUMN public.organization_nfe_configs.sequencia_nfe_bloqueada IS 'Bloqueia emissão quando a sequência efetiva da Notaas diverge da sequência fiscal esperada.';

COMMENT ON COLUMN public.organization_nfe_configs.ambiente_provedor IS 'Ambiente efetivo detectado nos retornos da Notaas: producao ou homologacao';

COMMENT ON COLUMN public.organization_nfe_configs.ambiente_provedor_verificado_em IS 'Data da última detecção do ambiente efetivo do provedor';

COMMENT ON COLUMN public.organization_nfe_configs.sequencia_nfe_desbloqueada_por IS 'Usuário que confirmou o alinhamento manual da sequência na Notaas';

COMMENT ON COLUMN public.organization_nfe_configs.sequencia_nfe_desbloqueada_em IS 'Data da confirmação de alinhamento da sequência';

COMMENT ON COLUMN public.organization_nfe_configs.sequencia_nfe_serie_confirmada IS 'Série fiscal confirmada no desbloqueio';

COMMENT ON COLUMN public.organization_nfe_configs.sequencia_nfe_proximo_numero_confirmado IS 'Próximo número declarado como configurado na Notaas';

CREATE TABLE public.organizations (
    address text,
    city text,
    cnpj text,
    created_at timestamp with time zone DEFAULT now(),
    email text,
    global_quota_value numeric,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    is_active boolean DEFAULT true,
    logo_url text,
    name text NOT NULL,
    org_type public.org_type DEFAULT 'cooperativa'::public.org_type NOT NULL,
    phone text,
    settings jsonb DEFAULT '{}'::jsonb,
    state text,
    updated_at timestamp with time zone DEFAULT now(),
    slug text NOT NULL,
    app_display_name text,
    app_primary_color text,
    app_welcome_message text,
    zip_code text,
    legal_rep_name text,
    legal_rep_cpf text,
    bank_name text,
    bank_branch text,
    bank_account text,
    CONSTRAINT organizations_slug_format CHECK ((slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'::text)),
    CONSTRAINT organizations_slug_not_reserved CHECK ((slug <> ALL (ARRAY['www'::text, 'app'::text, 'admin'::text, 'api'::text, 'pnae'::text, 'gestor'::text, 'auth'::text, 'login'::text, 'public'::text, 'static'::text, 'assets'::text, 'mail'::text, 'email'::text, 'dev'::text, 'staging'::text, 'preview'::text, 'cdn'::text, 'support'::text])))
);

CREATE TABLE public.paa_contracts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    production_id uuid NOT NULL,
    contract_number character varying NOT NULL,
    contract_value numeric NOT NULL,
    expected_pickup_date date NOT NULL,
    message_to_producer text,
    whatsapp_message_sent boolean DEFAULT false,
    status character varying DEFAULT 'accepted'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    contract_type character varying DEFAULT 'PAA'::character varying,
    value_per_kg numeric,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

COMMENT ON TABLE public.paa_contracts IS 'Contratos PAA para produções aceitas';

CREATE TABLE public.pedidos_catalogo (
    cliente_nome text NOT NULL,
    cliente_telefone text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    endereco jsonb,
    frete_gratis boolean DEFAULT false NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    itens jsonb DEFAULT '[]'::jsonb NOT NULL,
    observacoes text,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    status text DEFAULT 'pendente'::text NOT NULL,
    subtotal numeric DEFAULT 0 NOT NULL,
    total numeric DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    valor_frete numeric DEFAULT 0 NOT NULL
);

CREATE TABLE public.pedidos_whatsapp (
    cliente_nome text,
    cliente_telefone text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    endereco text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    itens jsonb DEFAULT '[]'::jsonb,
    observacoes text,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    origem text,
    status text DEFAULT 'pendente'::text,
    total numeric
);

CREATE TABLE public.pnae_configuracoes (
    chave text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    descricao text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    valor text NOT NULL
);

CREATE TABLE public.pnae_contratos (
    assinado_cooperativa_em timestamp with time zone,
    assinado_cooperativa_por text,
    assinado_prefeitura_em timestamp with time zone,
    assinado_prefeitura_por text,
    cooperativa_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    documento_path text,
    edital_id uuid NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    numero_contrato text,
    objeto text,
    observacoes text,
    proposta_id uuid NOT NULL,
    status text DEFAULT 'rascunho'::text NOT NULL,
    total_contratado numeric DEFAULT 0 NOT NULL,
    total_entregue numeric DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    vigencia_fim date,
    vigencia_inicio date
);

CREATE TABLE public.pnae_cooperativa_prefeitura (
    cooperativa_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    prefeitura_id uuid NOT NULL,
    vinculado_por text
);

CREATE TABLE public.pnae_cooperativas (
    cidade text,
    cnpj text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    data_limite_pendencia date,
    email text,
    endereco text,
    estado text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    latitude double precision,
    longitude double precision,
    nome text NOT NULL,
    observacao_rejeicao text,
    organization_id uuid NOT NULL,
    prefeitura_id uuid,
    responsavel text,
    status_homologacao text DEFAULT 'pendente'::text NOT NULL,
    telefone text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.pnae_documentos (
    cooperativa_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    file_path text NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nome_arquivo text NOT NULL,
    observacao text,
    solicitado_por text,
    status text DEFAULT 'pendente'::text NOT NULL,
    tipo text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.pnae_editais (
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    data_abertura date NOT NULL,
    data_fechamento date NOT NULL,
    descricao text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    numero_edital text,
    organization_id uuid NOT NULL,
    prefeitura_id uuid,
    status text DEFAULT 'aberto'::text NOT NULL,
    titulo text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.pnae_edital_itens (
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    edital_id uuid NOT NULL,
    especificacao text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nome_produto text NOT NULL,
    preco_teto numeric NOT NULL,
    quantidade numeric NOT NULL,
    unidade text DEFAULT 'kg'::text NOT NULL
);

CREATE TABLE public.pnae_entrega_itens (
    contrato_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    data_efetiva date,
    data_prevista date NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    observacao text,
    ponto_entrega_id uuid NOT NULL,
    proposta_item_id uuid,
    quantidade numeric NOT NULL,
    quantidade_recebida numeric,
    registrado_por uuid,
    status text DEFAULT 'agendada'::text,
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.pnae_entregas (
    contrato_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    data_entrega date NOT NULL,
    guia_file_path text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    observacao text,
    quantidade numeric NOT NULL
);

CREATE TABLE public.pnae_estoque_marketplace (
    cooperativa_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    preco_sugerido numeric,
    produto text NOT NULL,
    quantidade_disponivel numeric DEFAULT 0 NOT NULL,
    unidade text DEFAULT 'kg'::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.pnae_homologacao_mensagens (
    autor_nome text NOT NULL,
    autor_tipo text NOT NULL,
    cooperativa_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    mensagem text NOT NULL,
    tipo text DEFAULT 'mensagem'::text NOT NULL
);

CREATE TABLE public.pnae_hub_alertas (
    cooperativa_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    lido boolean DEFAULT false NOT NULL,
    mensagem text,
    referencia_id text,
    tipo text DEFAULT 'info'::text NOT NULL,
    titulo text NOT NULL
);

CREATE TABLE public.pnae_lista_produtos (
    categoria text,
    created_at timestamp with time zone DEFAULT now(),
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    is_active boolean DEFAULT true,
    nome_produto text NOT NULL,
    observacoes text,
    periodicidade text,
    prefeitura_id uuid NOT NULL,
    quantidade_estimada numeric,
    unidade text DEFAULT 'kg'::text
);

CREATE TABLE public.pnae_matriculas (
    ano_referencia integer DEFAULT (EXTRACT(year FROM now()))::integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    modalidade public.pnae_modalidade_ensino NOT NULL,
    prefeitura_id uuid NOT NULL,
    quantidade_alunos integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    valor_per_capita numeric DEFAULT 0 NOT NULL
);

CREATE TABLE public.pnae_ponto_usuarios (
    created_at timestamp with time zone DEFAULT now(),
    email text NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    is_active boolean DEFAULT true,
    nome text NOT NULL,
    ponto_entrega_id uuid NOT NULL,
    prefeitura_id uuid NOT NULL,
    senha text NOT NULL,
    tipo text
);

CREATE TABLE public.pnae_pontos_entrega (
    created_at timestamp with time zone DEFAULT now(),
    endereco text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    is_active boolean DEFAULT true,
    nome text NOT NULL,
    prefeitura_id uuid NOT NULL,
    responsavel_nome text,
    telefone text,
    tipo text
);

CREATE TABLE public.pnae_prefeituras (
    cidade text,
    cnpj text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    email text,
    estado text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nome text NOT NULL,
    responsavel text,
    status text DEFAULT 'ativo'::text NOT NULL,
    telefone text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.pnae_proposta_documentos (
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    file_path text NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nome_arquivo text NOT NULL,
    proposta_id uuid NOT NULL,
    tipo_documento text DEFAULT 'outro'::text NOT NULL
);

CREATE TABLE public.pnae_proposta_itens (
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    cronograma_entrega text,
    edital_item_id uuid NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    preco_ofertado numeric NOT NULL,
    production_ids text[],
    proposta_id uuid NOT NULL,
    quantidade_ofertada numeric NOT NULL
);

CREATE TABLE public.pnae_propostas (
    assinado_em timestamp with time zone,
    assinado_por text,
    cooperativa_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    edital_id uuid NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    observacoes text,
    rascunho boolean DEFAULT false,
    status text DEFAULT 'enviada'::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    valor_total numeric
);

CREATE TABLE public.pnae_termos_compromisso (
    aceite_digital_em timestamp with time zone,
    aceite_por text,
    ano_referencia integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    meta_agricultura_familiar numeric DEFAULT 0 NOT NULL,
    meta_percentual numeric DEFAULT 30 NOT NULL,
    observacoes text,
    prefeitura_id uuid NOT NULL,
    status public.pnae_termo_status DEFAULT 'rascunho'::public.pnae_termo_status NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    valor_total_pnae numeric DEFAULT 0 NOT NULL
);

CREATE TABLE public.pnae_tomada_preco_itens (
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    especificacao text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nome_produto text NOT NULL,
    quantidade numeric DEFAULT 0 NOT NULL,
    tomada_preco_id uuid NOT NULL,
    unidade text DEFAULT 'kg'::text NOT NULL
);

CREATE TABLE public.pnae_tomada_preco_respostas (
    cooperativa_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    item_id uuid NOT NULL,
    observacao text,
    preco_ofertado numeric NOT NULL,
    tomada_preco_id uuid NOT NULL
);

CREATE TABLE public.pnae_tomada_precos (
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    data_limite date NOT NULL,
    descricao text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    prefeitura_id uuid,
    status text DEFAULT 'aberta'::text NOT NULL,
    titulo text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.pnae_usuarios (
    created_at timestamp with time zone DEFAULT now(),
    email text NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    is_active boolean DEFAULT true,
    nome text NOT NULL,
    organization_name text,
    prefeitura_id uuid,
    senha text NOT NULL,
    tipo text NOT NULL,
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.producer_limits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    program_type character varying NOT NULL,
    annual_limit numeric NOT NULL,
    used_amount numeric DEFAULT 0 NOT NULL,
    year integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.producer_program_limits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    program_type public.government_program_type NOT NULL,
    year integer DEFAULT EXTRACT(year FROM now()) NOT NULL,
    annual_limit numeric DEFAULT 20000 NOT NULL,
    used_amount numeric DEFAULT 0 NOT NULL,
    remaining_amount numeric GENERATED ALWAYS AS ((annual_limit - used_amount)) STORED,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.production_contract_links (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    production_id uuid,
    contract_product_id uuid NOT NULL,
    linked_quantity numeric NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    stock_item_id uuid,
    delivery_route_out_id uuid,
    delivered_at date,
    source_member_name text,
    CONSTRAINT production_contract_links_origin_check CHECK (((production_id IS NOT NULL) OR (stock_item_id IS NOT NULL)))
);

CREATE TABLE public.production_delivery (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    contract_id uuid NOT NULL,
    delivery_location text,
    expected_delivery_date date,
    actual_delivery_date date,
    delivery_status character varying DEFAULT 'in_transit'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    driver_id uuid,
    vehicle_id uuid,
    delivery_point_id uuid
);

COMMENT ON TABLE public.production_delivery IS 'Gestão de entregas para produções em rota';

CREATE TABLE public.production_payments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    production_id uuid NOT NULL,
    route_id uuid NOT NULL,
    payment_date date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    notes text,
    status character varying DEFAULT 'pending'::character varying,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying NOT NULL,
    category character varying,
    unit character varying DEFAULT 'kg'::character varying NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    image_url text,
    descricao_catalogo text,
    disponivel_catalogo boolean DEFAULT false,
    estoque_venda numeric DEFAULT 0,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    price_per_unit numeric DEFAULT 0 NOT NULL,
    codigo text,
    ncm text,
    cest text,
    cfop_padrao text,
    origem text DEFAULT '0'::text,
    cst_padrao text,
    csosn_padrao text,
    cst_ibscbs text,
    cclasstrib text
);

CREATE TABLE public.profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    name character varying NOT NULL,
    email character varying NOT NULL,
    role character varying DEFAULT 'user'::character varying NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid
);

CREATE TABLE public.projects (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying NOT NULL,
    description text,
    city character varying,
    state character varying,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.prospeccao_campanhas (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    nome text NOT NULL,
    tipos text[] DEFAULT '{}'::text[] NOT NULL,
    cidade text,
    estado text,
    produtos text[] DEFAULT '{}'::text[] NOT NULL,
    limite_creditos integer DEFAULT 20 NOT NULL,
    creditos_usados integer DEFAULT 0 NOT NULL,
    total_encontrados integer DEFAULT 0 NOT NULL,
    total_novos integer DEFAULT 0 NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.prospeccao_credits (
    created_at timestamp with time zone DEFAULT now(),
    creditos_total integer DEFAULT 100 NOT NULL,
    creditos_usados integer DEFAULT 0 NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    mes_referencia text NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.purchase_campaign_adhesions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    member_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    quantity numeric(14,3) NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT purchase_campaign_adhesions_quantity_check CHECK ((quantity > (0)::numeric))
);

CREATE TABLE public.purchase_campaign_quotes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    supplier_name text NOT NULL,
    supplier_contact text,
    unit_price numeric(14,2) NOT NULL,
    delivery_days integer,
    payment_terms text,
    notes text,
    is_winner boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.purchase_campaigns (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    name text NOT NULL,
    description text,
    photo_url text,
    unit text DEFAULT 'un'::text NOT NULL,
    estimated_price numeric(14,2),
    min_quantity numeric(14,3),
    max_quantity numeric(14,3),
    starts_at date NOT NULL,
    ends_at date NOT NULL,
    status text DEFAULT 'rascunho'::text NOT NULL,
    final_price numeric(14,2),
    winning_quote_id uuid,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    min_total_quantity numeric,
    CONSTRAINT purchase_campaigns_status_check CHECK ((status = ANY (ARRAY['rascunho'::text, 'aberta'::text, 'encerrada'::text, 'cotando'::text, 'fechada'::text, 'cancelada'::text])))
);

CREATE TABLE public.radar_chamada_versoes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    chamada_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    tipo text DEFAULT 'captura'::text NOT NULL,
    hash text NOT NULL,
    url text,
    arquivos jsonb DEFAULT '[]'::jsonb NOT NULL,
    texto text,
    raw jsonb,
    captured_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.radar_chamadas (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    chave text NOT NULL,
    origem text DEFAULT 'pncp'::text NOT NULL,
    numero_controle_pncp text,
    cnpj_comprador text,
    ano integer,
    sequencial integer,
    numero text,
    orgao text,
    uf text,
    municipio text,
    objeto text,
    url_origem text,
    data_publicacao timestamp with time zone,
    data_abertura timestamp with time zone,
    prazo_final timestamp with time zone,
    status text DEFAULT 'aberto'::text NOT NULL,
    confirmada boolean DEFAULT true NOT NULL,
    itens jsonb DEFAULT '[]'::jsonb NOT NULL,
    aderencia integer,
    resumo_compatibilidade text,
    extracao jsonb,
    comparacao jsonb,
    minuta text,
    pendencias jsonb DEFAULT '[]'::jsonb NOT NULL,
    revisao_status text DEFAULT 'nova'::text NOT NULL,
    ultima_atualizacao_fonte timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    codigo_ibge text,
    lat double precision,
    lng double precision
);

CREATE TABLE public.radar_cron_token (
    id integer DEFAULT 1 NOT NULL,
    token text DEFAULT encode(extensions.gen_random_bytes(32), 'hex'::text) NOT NULL
);

CREATE TABLE public.radar_execucoes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    tipo text NOT NULL,
    status text DEFAULT 'executando'::text NOT NULL,
    cursor_data date,
    detalhes jsonb DEFAULT '{}'::jsonb NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone
);

CREATE TABLE public.radar_fontes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    nome text NOT NULL,
    url text NOT NULL,
    tipo text DEFAULT 'portal'::text NOT NULL,
    ativo boolean DEFAULT true NOT NULL,
    ultimo_hash text,
    ultima_verificacao timestamp with time zone,
    ultimo_status text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    municipio text,
    distancia_km numeric,
    sugerida_por_ia boolean DEFAULT false NOT NULL,
    verificada boolean DEFAULT false NOT NULL,
    url_efetiva text,
    ultimo_resultado integer,
    ultimo_id_lido integer,
    ultima_leitura_ok timestamp with time zone,
    estado jsonb DEFAULT '{}'::jsonb NOT NULL
);

CREATE TABLE public.radar_municipios (
    codigo_ibge text NOT NULL,
    nome text NOT NULL,
    uf text NOT NULL,
    lat double precision NOT NULL,
    lng double precision NOT NULL
);

CREATE TABLE public.radar_perfil (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    ufs text[] DEFAULT '{}'::text[] NOT NULL,
    municipios text[] DEFAULT '{}'::text[] NOT NULL,
    certificacoes text[] DEFAULT '{}'::text[] NOT NULL,
    documentos text[] DEFAULT '{}'::text[] NOT NULL,
    capacidade_entrega text,
    beneficiamento boolean DEFAULT false NOT NULL,
    termos_busca text[] DEFAULT ARRAY['agricultura familiar'::text, 'pnae'::text, 'alimentação escolar'::text, 'gêneros alimentícios'::text] NOT NULL,
    modalidades integer[] DEFAULT ARRAY[8, 9, 12] NOT NULL,
    monitor_ativo boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    base_municipio text,
    base_codigo_ibge text,
    base_lat double precision,
    base_lng double precision,
    raio_km integer
);

CREATE TABLE public.radar_produtos (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    nome text NOT NULL,
    sinonimos text[] DEFAULT '{}'::text[] NOT NULL,
    unidade text DEFAULT 'kg'::text NOT NULL,
    volume_mensal jsonb DEFAULT '{}'::jsonb NOT NULL,
    origem text,
    observacoes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.recurring_transactions (
    amount numeric NOT NULL,
    bank_account_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    description text NOT NULL,
    end_date date,
    frequency text NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    is_active boolean DEFAULT true,
    next_due_date date NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id(),
    project_id uuid,
    start_date date NOT NULL,
    transaction_type text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.revenue_types (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.route_productions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    route_id uuid NOT NULL,
    production_id uuid NOT NULL,
    delivery_order integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    validated_quantity numeric,
    original_quantity numeric,
    validation_status character varying DEFAULT 'pending'::character varying,
    validated_at timestamp with time zone,
    validated_by uuid,
    validation_notes text,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

COMMENT ON COLUMN public.route_productions.validated_quantity IS 'Quantidade validada pelo motorista durante a coleta';

COMMENT ON COLUMN public.route_productions.original_quantity IS 'Quantidade original informada pelo produtor';

COMMENT ON COLUMN public.route_productions.validation_status IS 'Status da validação: pending, validated, discrepancy';

COMMENT ON COLUMN public.route_productions.validated_at IS 'Data e hora da validação';

COMMENT ON COLUMN public.route_productions.validated_by IS 'Usuário que fez a validação (motorista)';

COMMENT ON COLUMN public.route_productions.validation_notes IS 'Observações sobre a validação/discrepâncias';

CREATE TABLE public.shopping_cart (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    government_entity_id uuid NOT NULL,
    production_id uuid NOT NULL,
    requested_quantity numeric NOT NULL,
    unit_price numeric,
    total_price numeric,
    session_id character varying,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.stock_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    route_production_id uuid,
    product_type character varying NOT NULL,
    quantity numeric NOT NULL,
    unit character varying DEFAULT 'kg'::character varying NOT NULL,
    collection_date date NOT NULL,
    member_name character varying NOT NULL,
    quality_grade character varying DEFAULT 'A'::character varying,
    value_per_unit numeric,
    total_value numeric,
    status character varying DEFAULT 'available'::character varying NOT NULL,
    reserved_quantity numeric DEFAULT 0,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    sale_price numeric,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.stock_movements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    product_id uuid NOT NULL,
    movement_type character varying NOT NULL,
    quantity numeric NOT NULL,
    unit_cost numeric(10,2),
    unit_price numeric(10,2),
    total_cost numeric(10,2),
    total_revenue numeric(10,2),
    reason character varying,
    notes text,
    reference_document character varying,
    movement_date timestamp with time zone DEFAULT now() NOT NULL,
    integrated_to_cashflow boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.store_products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    name character varying NOT NULL,
    description text,
    category character varying,
    unit character varying DEFAULT 'un'::character varying NOT NULL,
    cost_price numeric(10,2),
    sale_price numeric(10,2) NOT NULL,
    current_stock numeric DEFAULT 0 NOT NULL,
    min_stock numeric DEFAULT 0,
    max_stock numeric,
    barcode character varying,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.stores (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying NOT NULL,
    description text,
    address text,
    city character varying,
    state character varying,
    zip_code character varying,
    phone character varying,
    email character varying,
    manager_name character varying,
    is_active boolean DEFAULT true NOT NULL,
    store_type character varying DEFAULT 'general'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.tabela_frete (
    ativo boolean DEFAULT true NOT NULL,
    cidade text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    dia_corte text,
    dias_entrega integer,
    estado text DEFAULT 'MT'::text NOT NULL,
    horario_corte text,
    horario_fim text,
    horario_inicio text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    observacoes_entrega text,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    quantidade_frete_gratis numeric,
    quantidade_minima numeric,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    valor_frete numeric DEFAULT 0 NOT NULL
);

CREATE TABLE public.textos_prospeccao (
    ativo boolean DEFAULT true,
    categoria text,
    created_at timestamp with time zone DEFAULT now(),
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    texto text NOT NULL,
    titulo text NOT NULL
);

CREATE TABLE public.training_videos (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    description text,
    category text DEFAULT 'Geral'::text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    storage_path text,
    youtube_url text,
    is_published boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.user_organizations (
    created_at timestamp with time zone DEFAULT now(),
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    is_default boolean DEFAULT false,
    organization_id uuid NOT NULL,
    role public.org_role DEFAULT 'user'::public.org_role NOT NULL,
    updated_at timestamp with time zone DEFAULT now(),
    user_id uuid NOT NULL
);

CREATE TABLE public.user_permissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    page_route character varying NOT NULL,
    can_access boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.user_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    role public.app_role NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.vehicles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    plate character varying NOT NULL,
    model character varying NOT NULL,
    brand character varying,
    year integer,
    capacity_kg numeric,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid DEFAULT public.get_current_organization_id()
);

CREATE TABLE public.whatsapp_instances (
    api_key text NOT NULL,
    base_url text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    instance_name text NOT NULL,
    instance_type text DEFAULT 'comercial'::text,
    is_connected boolean DEFAULT false,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    status text,
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.whatsapp_messages (
    contact_name text,
    content text,
    created_at timestamp with time zone DEFAULT now(),
    direction text NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    instance_type text DEFAULT 'comercial'::text NOT NULL,
    message_id text,
    message_type text DEFAULT 'text'::text,
    organization_id uuid DEFAULT public.get_current_organization_id() NOT NULL,
    phone text NOT NULL
);

ALTER TABLE ONLY private.app_config
    ADD CONSTRAINT app_config_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.accounts_payable
    ADD CONSTRAINT accounts_payable_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.accounts_receivable
    ADD CONSTRAINT accounts_receivable_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.api_usage_log
    ADD CONSTRAINT api_usage_log_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.bank_accounts
    ADD CONSTRAINT bank_accounts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.bank_reconciliation
    ADD CONSTRAINT bank_reconciliation_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.campanhas_disparo
    ADD CONSTRAINT campanhas_disparo_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.cash_inflows
    ADD CONSTRAINT cash_inflows_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.cash_outflows
    ADD CONSTRAINT cash_outflows_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.cashflow_attachments
    ADD CONSTRAINT cashflow_attachments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.catalogo_config
    ADD CONSTRAINT catalogo_config_organization_id_key UNIQUE (organization_id);

ALTER TABLE ONLY public.catalogo_config
    ADD CONSTRAINT catalogo_config_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.chatbot_agents
    ADD CONSTRAINT chatbot_agents_org_type_key UNIQUE (organization_id, agent_type);

ALTER TABLE ONLY public.chatbot_agents
    ADD CONSTRAINT chatbot_agents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_delivery_request_items
    ADD CONSTRAINT client_delivery_request_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_delivery_requests
    ADD CONSTRAINT client_delivery_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_menu_items
    ADD CONSTRAINT client_menu_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_menus
    ADD CONSTRAINT client_menus_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_notifications
    ADD CONSTRAINT client_notifications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_push_tokens
    ADD CONSTRAINT client_push_tokens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_push_tokens
    ADD CONSTRAINT client_push_tokens_user_id_token_key UNIQUE (user_id, token);

ALTER TABLE ONLY public.client_stock_movements
    ADD CONSTRAINT client_stock_movements_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_stock_settings
    ADD CONSTRAINT client_stock_settings_contract_id_contract_product_id_key UNIQUE (contract_id, contract_product_id);

ALTER TABLE ONLY public.client_stock_settings
    ADD CONSTRAINT client_stock_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.communities
    ADD CONSTRAINT communities_name_key UNIQUE (name);

ALTER TABLE ONLY public.communities
    ADD CONSTRAINT communities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contract_product_members
    ADD CONSTRAINT contract_product_members_contract_product_id_member_id_key UNIQUE (contract_product_id, member_id);

ALTER TABLE ONLY public.contract_product_members
    ADD CONSTRAINT contract_product_members_contract_product_id_unique UNIQUE (contract_product_id);

COMMENT ON CONSTRAINT contract_product_members_contract_product_id_unique ON public.contract_product_members IS 'Ensures each contract product has only one linked producer';

ALTER TABLE ONLY public.contract_product_members
    ADD CONSTRAINT contract_product_members_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contract_products
    ADD CONSTRAINT contract_products_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT contracts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.conversas_whatsapp
    ADD CONSTRAINT conversas_whatsapp_org_tel_type_key UNIQUE (organization_id, contato_telefone, instance_type);

ALTER TABLE ONLY public.conversas_whatsapp
    ADD CONSTRAINT conversas_whatsapp_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.cooperative_documents
    ADD CONSTRAINT cooperative_documents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.cooperative_participation
    ADD CONSTRAINT cooperative_participation_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.cooperative_quota_payments
    ADD CONSTRAINT cooperative_quota_payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.crm_leads
    ADD CONSTRAINT crm_leads_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.crops
    ADD CONSTRAINT crops_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.delivery_points
    ADD CONSTRAINT delivery_points_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.delivery_route_items
    ADD CONSTRAINT delivery_route_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.delivery_routes_out
    ADD CONSTRAINT delivery_routes_out_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.delivery_routes_out
    ADD CONSTRAINT delivery_routes_out_route_code_key UNIQUE (route_code);

ALTER TABLE ONLY public.delivery_routes
    ADD CONSTRAINT delivery_routes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.disparo_mensagens
    ADD CONSTRAINT disparo_mensagens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.distribution_centers
    ADD CONSTRAINT distribution_centers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT drivers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.expense_types
    ADD CONSTRAINT expense_types_name_key UNIQUE (name);

ALTER TABLE ONLY public.expense_types
    ADD CONSTRAINT expense_types_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.external_users
    ADD CONSTRAINT external_users_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.external_users
    ADD CONSTRAINT external_users_user_id_contract_id_key UNIQUE (user_id, contract_id);

ALTER TABLE ONLY public.external_users
    ADD CONSTRAINT external_users_user_id_key UNIQUE (user_id);

ALTER TABLE ONLY public.government_entities
    ADD CONSTRAINT government_entities_cnpj_key UNIQUE (cnpj);

ALTER TABLE ONLY public.government_entities
    ADD CONSTRAINT government_entities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.id_card_settings
    ADD CONSTRAINT id_card_settings_organization_id_key UNIQUE (organization_id);

ALTER TABLE ONLY public.id_card_settings
    ADD CONSTRAINT id_card_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.land_information
    ADD CONSTRAINT land_information_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.lead_interacoes
    ADD CONSTRAINT lead_interacoes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.lead_mensagens_enviadas
    ADD CONSTRAINT lead_mensagens_enviadas_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.marketplace_contracts
    ADD CONSTRAINT marketplace_contracts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.marketplace_offers
    ADD CONSTRAINT marketplace_offers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.member_cashflow_entries
    ADD CONSTRAINT member_cashflow_entries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.member_dependents
    ADD CONSTRAINT member_dependents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.member_documents
    ADD CONSTRAINT member_documents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.member_notifications
    ADD CONSTRAINT member_notifications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.member_organizations
    ADD CONSTRAINT member_organizations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.member_payments
    ADD CONSTRAINT member_payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.member_production
    ADD CONSTRAINT member_production_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.member_production_plan
    ADD CONSTRAINT member_production_plan_member_id_product_type_year_month_key UNIQUE (member_id, product_type, year, month);

ALTER TABLE ONLY public.member_production_plan
    ADD CONSTRAINT member_production_plan_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.member_profile_updates
    ADD CONSTRAINT member_profile_updates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.member_push_tokens
    ADD CONSTRAINT member_push_tokens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.member_push_tokens
    ADD CONSTRAINT member_push_tokens_token_key UNIQUE (token);

ALTER TABLE ONLY public.member_spouses
    ADD CONSTRAINT member_spouses_member_id_key UNIQUE (member_id);

ALTER TABLE ONLY public.member_spouses
    ADD CONSTRAINT member_spouses_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_cpf_key UNIQUE (cpf);

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_email_key UNIQUE (email);

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.nfe_destinatarios
    ADD CONSTRAINT nfe_destinatarios_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.nfe_document_items
    ADD CONSTRAINT nfe_document_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.nfe_documents
    ADD CONSTRAINT nfe_documents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.nfe_webhook_logs
    ADD CONSTRAINT nfe_webhook_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.notification_campaigns
    ADD CONSTRAINT notification_campaigns_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.organization_api_limits
    ADD CONSTRAINT organization_api_limits_organization_id_service_key UNIQUE (organization_id, service);

ALTER TABLE ONLY public.organization_api_limits
    ADD CONSTRAINT organization_api_limits_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.organization_nfe_configs
    ADD CONSTRAINT organization_nfe_configs_pkey PRIMARY KEY (organization_id);

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.paa_contracts
    ADD CONSTRAINT paa_contracts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pedidos_catalogo
    ADD CONSTRAINT pedidos_catalogo_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pedidos_whatsapp
    ADD CONSTRAINT pedidos_whatsapp_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_configuracoes
    ADD CONSTRAINT pnae_configuracoes_chave_key UNIQUE (chave);

ALTER TABLE ONLY public.pnae_configuracoes
    ADD CONSTRAINT pnae_configuracoes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_contratos
    ADD CONSTRAINT pnae_contratos_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_cooperativa_prefeitura
    ADD CONSTRAINT pnae_coop_pref_key UNIQUE (cooperativa_id, prefeitura_id);

ALTER TABLE ONLY public.pnae_cooperativa_prefeitura
    ADD CONSTRAINT pnae_cooperativa_prefeitura_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_cooperativas
    ADD CONSTRAINT pnae_cooperativas_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_documentos
    ADD CONSTRAINT pnae_documentos_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_editais
    ADD CONSTRAINT pnae_editais_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_edital_itens
    ADD CONSTRAINT pnae_edital_itens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_entrega_itens
    ADD CONSTRAINT pnae_entrega_itens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_entregas
    ADD CONSTRAINT pnae_entregas_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_estoque_marketplace
    ADD CONSTRAINT pnae_estoque_marketplace_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_homologacao_mensagens
    ADD CONSTRAINT pnae_homologacao_mensagens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_hub_alertas
    ADD CONSTRAINT pnae_hub_alertas_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_lista_produtos
    ADD CONSTRAINT pnae_lista_produtos_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_matriculas
    ADD CONSTRAINT pnae_matriculas_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_matriculas
    ADD CONSTRAINT pnae_matriculas_pref_mod_ano_key UNIQUE (prefeitura_id, modalidade, ano_referencia);

ALTER TABLE ONLY public.pnae_ponto_usuarios
    ADD CONSTRAINT pnae_ponto_usuarios_email_key UNIQUE (email);

ALTER TABLE ONLY public.pnae_ponto_usuarios
    ADD CONSTRAINT pnae_ponto_usuarios_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_pontos_entrega
    ADD CONSTRAINT pnae_pontos_entrega_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_prefeituras
    ADD CONSTRAINT pnae_prefeituras_cnpj_key UNIQUE (cnpj);

ALTER TABLE ONLY public.pnae_prefeituras
    ADD CONSTRAINT pnae_prefeituras_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_proposta_documentos
    ADD CONSTRAINT pnae_proposta_documentos_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_proposta_itens
    ADD CONSTRAINT pnae_proposta_itens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_propostas
    ADD CONSTRAINT pnae_propostas_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_termos_compromisso
    ADD CONSTRAINT pnae_termos_compromisso_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_tomada_preco_itens
    ADD CONSTRAINT pnae_tomada_preco_itens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_tomada_preco_respostas
    ADD CONSTRAINT pnae_tomada_preco_respostas_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_tomada_precos
    ADD CONSTRAINT pnae_tomada_precos_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.pnae_usuarios
    ADD CONSTRAINT pnae_usuarios_email_key UNIQUE (email);

ALTER TABLE ONLY public.pnae_usuarios
    ADD CONSTRAINT pnae_usuarios_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.producer_limits
    ADD CONSTRAINT producer_limits_member_id_program_type_year_key UNIQUE (member_id, program_type, year);

ALTER TABLE ONLY public.producer_limits
    ADD CONSTRAINT producer_limits_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.producer_program_limits
    ADD CONSTRAINT producer_program_limits_member_id_program_type_year_key UNIQUE (member_id, program_type, year);

ALTER TABLE ONLY public.producer_program_limits
    ADD CONSTRAINT producer_program_limits_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.production_contract_links
    ADD CONSTRAINT production_contract_links_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.production_delivery
    ADD CONSTRAINT production_delivery_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.production_payments
    ADD CONSTRAINT production_payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_user_id_key UNIQUE (user_id);

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_name_key UNIQUE (name);

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.prospeccao_campanhas
    ADD CONSTRAINT prospeccao_campanhas_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.prospeccao_credits
    ADD CONSTRAINT prospeccao_credits_org_mes_key UNIQUE (organization_id, mes_referencia);

ALTER TABLE ONLY public.prospeccao_credits
    ADD CONSTRAINT prospeccao_credits_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.purchase_campaign_adhesions
    ADD CONSTRAINT purchase_campaign_adhesions_campaign_id_member_id_key UNIQUE (campaign_id, member_id);

ALTER TABLE ONLY public.purchase_campaign_adhesions
    ADD CONSTRAINT purchase_campaign_adhesions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.purchase_campaign_quotes
    ADD CONSTRAINT purchase_campaign_quotes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.purchase_campaigns
    ADD CONSTRAINT purchase_campaigns_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.radar_chamada_versoes
    ADD CONSTRAINT radar_chamada_versoes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.radar_chamadas
    ADD CONSTRAINT radar_chamadas_organization_id_chave_key UNIQUE (organization_id, chave);

ALTER TABLE ONLY public.radar_chamadas
    ADD CONSTRAINT radar_chamadas_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.radar_cron_token
    ADD CONSTRAINT radar_cron_token_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.radar_execucoes
    ADD CONSTRAINT radar_execucoes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.radar_fontes
    ADD CONSTRAINT radar_fontes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.radar_municipios
    ADD CONSTRAINT radar_municipios_pkey PRIMARY KEY (codigo_ibge);

ALTER TABLE ONLY public.radar_perfil
    ADD CONSTRAINT radar_perfil_organization_id_key UNIQUE (organization_id);

ALTER TABLE ONLY public.radar_perfil
    ADD CONSTRAINT radar_perfil_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.radar_produtos
    ADD CONSTRAINT radar_produtos_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.recurring_transactions
    ADD CONSTRAINT recurring_transactions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.revenue_types
    ADD CONSTRAINT revenue_types_name_key UNIQUE (name);

ALTER TABLE ONLY public.revenue_types
    ADD CONSTRAINT revenue_types_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.route_productions
    ADD CONSTRAINT route_productions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.shopping_cart
    ADD CONSTRAINT shopping_cart_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.stock_items
    ADD CONSTRAINT stock_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.store_products
    ADD CONSTRAINT store_products_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT stores_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tabela_frete
    ADD CONSTRAINT tabela_frete_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.textos_prospeccao
    ADD CONSTRAINT textos_prospeccao_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.training_videos
    ADD CONSTRAINT training_videos_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_organizations
    ADD CONSTRAINT user_organizations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_organizations
    ADD CONSTRAINT user_organizations_user_id_organization_id_key UNIQUE (user_id, organization_id);

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT user_permissions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT user_permissions_user_id_page_route_key UNIQUE (user_id, page_route);

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role);

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT vehicles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.whatsapp_instances
    ADD CONSTRAINT whatsapp_instances_org_type_key UNIQUE (organization_id, instance_type);

ALTER TABLE ONLY public.whatsapp_instances
    ADD CONSTRAINT whatsapp_instances_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.whatsapp_messages
    ADD CONSTRAINT whatsapp_messages_pkey PRIMARY KEY (id);

CREATE INDEX client_menu_items_cp_idx ON public.client_menu_items USING btree (contract_product_id);

CREATE INDEX client_menu_items_menu_idx ON public.client_menu_items USING btree (menu_id);

CREATE INDEX client_menus_contract_id_menu_date_idx ON public.client_menus USING btree (contract_id, menu_date);

CREATE INDEX client_notifications_contract_id_created_at_idx ON public.client_notifications USING btree (contract_id, created_at DESC);

CREATE UNIQUE INDEX client_notifications_dedup ON public.client_notifications USING btree (contract_id, dedup_key) WHERE (dedup_key IS NOT NULL);

CREATE INDEX client_push_tokens_contract_idx ON public.client_push_tokens USING btree (contract_id);

CREATE INDEX client_stock_movements_contract_id_contract_product_id_idx ON public.client_stock_movements USING btree (contract_id, contract_product_id);

CREATE UNIQUE INDEX client_stock_movements_ref_uniq ON public.client_stock_movements USING btree (contract_id, contract_product_id, ref_key) WHERE (ref_key IS NOT NULL);

CREATE INDEX cooperative_documents_org_expiry_idx ON public.cooperative_documents USING btree (organization_id, expiry_date);

CREATE INDEX crm_leads_organization_id_score_idx ON public.crm_leads USING btree (organization_id, score);

CREATE INDEX idx_api_usage_org_service_date ON public.api_usage_log USING btree (organization_id, service, created_at);

CREATE INDEX idx_cdr_contract ON public.client_delivery_requests USING btree (contract_id);

CREATE INDEX idx_cdr_org ON public.client_delivery_requests USING btree (organization_id);

CREATE INDEX idx_cdr_status ON public.client_delivery_requests USING btree (status);

CREATE INDEX idx_cdri_request ON public.client_delivery_request_items USING btree (request_id);

CREATE INDEX idx_contract_products_contract_id ON public.contract_products USING btree (contract_id);

CREATE INDEX idx_contract_products_product_type ON public.contract_products USING btree (product_type);

CREATE INDEX idx_cooperative_participation_member_id ON public.cooperative_participation USING btree (member_id);

CREATE INDEX idx_delivery_points_active ON public.delivery_points USING btree (is_active);

CREATE INDEX idx_delivery_points_contract_id ON public.delivery_points USING btree (contract_id);

CREATE INDEX idx_delivery_routes_date ON public.delivery_routes USING btree (route_date);

CREATE INDEX idx_drivers_active ON public.drivers USING btree (is_active);

CREATE INDEX idx_land_information_member_id ON public.land_information USING btree (member_id);

CREATE INDEX idx_member_cashflow_member_date ON public.member_cashflow_entries USING btree (member_id, entry_date DESC);

CREATE INDEX idx_member_documents_member_id ON public.member_documents USING btree (member_id);

CREATE INDEX idx_member_production_member_id ON public.member_production USING btree (member_id);

CREATE INDEX idx_member_production_status ON public.member_production USING btree (status);

CREATE INDEX idx_member_profile_updates_org_status ON public.member_profile_updates USING btree (organization_id, status);

CREATE INDEX idx_members_community_id ON public.members USING btree (community_id);

CREATE INDEX idx_members_project_id ON public.members USING btree (project_id);

CREATE INDEX idx_mn_member_created ON public.member_notifications USING btree (member_id, created_at DESC);

CREATE INDEX idx_mn_member_unread ON public.member_notifications USING btree (member_id) WHERE (read_at IS NULL);

CREATE INDEX idx_mn_org ON public.member_notifications USING btree (organization_id, created_at DESC);

CREATE INDEX idx_mpp_member_year ON public.member_production_plan USING btree (member_id, year);

CREATE INDEX idx_mpp_org ON public.member_production_plan USING btree (organization_id);

CREATE INDEX idx_mpt_member ON public.member_push_tokens USING btree (member_id);

CREATE INDEX idx_mpt_org ON public.member_push_tokens USING btree (organization_id);

CREATE INDEX idx_nc_org ON public.notification_campaigns USING btree (organization_id, created_at DESC);

CREATE INDEX idx_nfe_document_items_document_id ON public.nfe_document_items USING btree (nfe_document_id);

CREATE INDEX idx_nfe_documents_created_at ON public.nfe_documents USING btree (created_at);

CREATE INDEX idx_nfe_documents_organization_id ON public.nfe_documents USING btree (organization_id);

CREATE INDEX idx_nfe_documents_provider_invoice_id ON public.nfe_documents USING btree (provider_invoice_id);

CREATE INDEX idx_nfe_documents_status ON public.nfe_documents USING btree (status);

CREATE INDEX idx_nfe_webhook_logs_organization_id ON public.nfe_webhook_logs USING btree (organization_id);

CREATE INDEX idx_paa_contracts_production_id ON public.paa_contracts USING btree (production_id);

CREATE INDEX idx_pca_campaign ON public.purchase_campaign_adhesions USING btree (campaign_id);

CREATE INDEX idx_pca_member ON public.purchase_campaign_adhesions USING btree (member_id);

CREATE INDEX idx_pcl_delivery_route_out ON public.production_contract_links USING btree (delivery_route_out_id);

CREATE INDEX idx_pcl_stock_item ON public.production_contract_links USING btree (stock_item_id);

CREATE INDEX idx_pcq_campaign ON public.purchase_campaign_quotes USING btree (campaign_id);

CREATE INDEX idx_production_contract_links_contract_product_id ON public.production_contract_links USING btree (contract_product_id);

CREATE INDEX idx_production_contract_links_production_id ON public.production_contract_links USING btree (production_id);

CREATE INDEX idx_production_delivery_contract_id ON public.production_delivery USING btree (contract_id);

CREATE INDEX idx_products_category ON public.products USING btree (category);

CREATE INDEX idx_products_is_active ON public.products USING btree (is_active);

CREATE INDEX idx_products_name ON public.products USING btree (name);

CREATE INDEX idx_purchase_campaigns_org ON public.purchase_campaigns USING btree (organization_id);

CREATE INDEX idx_purchase_campaigns_status ON public.purchase_campaigns USING btree (organization_id, status);

CREATE INDEX idx_route_productions_production_id ON public.route_productions USING btree (production_id);

CREATE INDEX idx_route_productions_route_id ON public.route_productions USING btree (route_id);

CREATE INDEX idx_vehicles_active ON public.vehicles USING btree (is_active);

CREATE INDEX lead_interacoes_lead_id_idx ON public.lead_interacoes USING btree (lead_id);

CREATE UNIQUE INDEX nfe_destinatarios_org_doc_idx ON public.nfe_destinatarios USING btree (organization_id, documento) WHERE ((documento IS NOT NULL) AND (documento <> ''::text));

CREATE INDEX nfe_destinatarios_org_nome_idx ON public.nfe_destinatarios USING btree (organization_id, nome);

CREATE UNIQUE INDEX organizations_slug_lower_unique ON public.organizations USING btree (lower(slug));

CREATE UNIQUE INDEX organizations_slug_unique ON public.organizations USING btree (slug);

CREATE INDEX radar_chamada_versoes_chamada_id_idx ON public.radar_chamada_versoes USING btree (chamada_id);

CREATE INDEX radar_chamadas_organization_id_prazo_final_idx ON public.radar_chamadas USING btree (organization_id, prazo_final);

CREATE TRIGGER client_delivery_stock AFTER INSERT OR UPDATE OF delivered_at ON public.production_contract_links FOR EACH ROW WHEN ((new.delivered_at IS NOT NULL)) EXECUTE FUNCTION public.client_delivery_stock_trigger();

CREATE CONSTRAINT TRIGGER client_menu_alert AFTER INSERT OR DELETE OR UPDATE ON public.client_menu_items DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.client_alert_change();

CREATE CONSTRAINT TRIGGER client_menu_status_alert AFTER UPDATE ON public.client_menus DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.client_alert_change();

CREATE TRIGGER client_menus_org BEFORE INSERT ON public.client_menus FOR EACH ROW EXECUTE FUNCTION public.client_fill_org();

CREATE TRIGGER client_menus_upd BEFORE UPDATE ON public.client_menus FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER client_receipt_notification AFTER INSERT ON public.client_stock_movements FOR EACH ROW EXECUTE FUNCTION public.client_notify_delivery();

CREATE TRIGGER client_request_stock AFTER UPDATE OF status ON public.client_delivery_requests FOR EACH ROW WHEN ((new.status = 'delivered'::text)) EXECUTE FUNCTION public.client_delivery_stock_trigger();

CREATE TRIGGER client_route_notification AFTER UPDATE OF status ON public.client_delivery_requests FOR EACH ROW EXECUTE FUNCTION public.client_notify_delivery();

CREATE CONSTRAINT TRIGGER client_settings_alert AFTER INSERT OR UPDATE ON public.client_stock_settings DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.client_alert_change();

CREATE TRIGGER client_settings_org BEFORE INSERT ON public.client_stock_settings FOR EACH ROW EXECUTE FUNCTION public.client_fill_org();

CREATE TRIGGER client_settings_upd BEFORE UPDATE ON public.client_stock_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE CONSTRAINT TRIGGER client_stock_alert AFTER INSERT OR UPDATE ON public.client_stock_movements DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.client_alert_change();

CREATE TRIGGER client_stock_guard BEFORE INSERT ON public.client_stock_movements FOR EACH ROW EXECUTE FUNCTION public.client_stock_guard();

CREATE TRIGGER create_stock_from_validated_production_trigger AFTER UPDATE ON public.route_productions FOR EACH ROW EXECUTE FUNCTION public.create_stock_from_validated_production();

CREATE TRIGGER dispatch_client_notification AFTER INSERT ON public.client_notifications FOR EACH ROW EXECUTE FUNCTION public.dispatch_client_notification();

CREATE TRIGGER ensure_single_default_org AFTER INSERT OR UPDATE OF is_default ON public.user_organizations FOR EACH ROW WHEN (new.is_default) EXECUTE FUNCTION public.ensure_single_default_org();

CREATE TRIGGER guard_user_organizations BEFORE INSERT OR DELETE OR UPDATE ON public.user_organizations FOR EACH ROW EXECUTE FUNCTION public.guard_user_organizations();

CREATE TRIGGER notify_cooperativas_tomada_preco AFTER INSERT ON public.pnae_tomada_precos FOR EACH ROW EXECUTE FUNCTION public.notify_cooperativas_tomada_preco();

CREATE TRIGGER protect_organization_critical_fields_trg BEFORE UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.protect_organization_critical_fields();

CREATE TRIGGER set_coop_docs_updated_at BEFORE UPDATE ON public.cooperative_documents FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER sync_admin_profile AFTER INSERT OR UPDATE OF role ON public.user_organizations FOR EACH ROW WHEN ((new.role = ANY (ARRAY['owner'::public.org_role, 'admin'::public.org_role]))) EXECUTE FUNCTION public.sync_admin_profile();

CREATE TRIGGER sync_category_changes AFTER UPDATE OF category ON public.products FOR EACH ROW WHEN (((old.category)::text IS DISTINCT FROM (new.category)::text)) EXECUTE FUNCTION public.update_category_references();

CREATE TRIGGER sync_product_name_changes AFTER UPDATE OF name ON public.products FOR EACH ROW WHEN (((old.name)::text IS DISTINCT FROM (new.name)::text)) EXECUTE FUNCTION public.update_product_references();

CREATE TRIGGER trg_enforce_external_users_limit BEFORE INSERT OR UPDATE ON public.external_users FOR EACH ROW EXECUTE FUNCTION public.enforce_external_users_limit();

CREATE TRIGGER trg_id_card_settings_updated_at BEFORE UPDATE ON public.id_card_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_notify_contract_product_member_linked AFTER INSERT ON public.contract_product_members FOR EACH ROW EXECUTE FUNCTION public.notify_contract_product_member_linked();

CREATE TRIGGER trg_notify_cooperative_document_inserted AFTER INSERT ON public.cooperative_documents FOR EACH ROW EXECUTE FUNCTION public.notify_cooperative_document_inserted();

CREATE TRIGGER trg_notify_purchase_campaign_open AFTER INSERT OR UPDATE OF status ON public.purchase_campaigns FOR EACH ROW EXECUTE FUNCTION public.notify_purchase_campaign_open();

CREATE TRIGGER trg_notify_route_production_validated AFTER UPDATE OF validation_status ON public.route_productions FOR EACH ROW EXECUTE FUNCTION public.notify_route_production_validated();

CREATE TRIGGER trg_org_api_limits_upd BEFORE UPDATE ON public.organization_api_limits FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_purchase_campaign_adhesions_updated_at BEFORE UPDATE ON public.purchase_campaign_adhesions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_purchase_campaign_quotes_updated_at BEFORE UPDATE ON public.purchase_campaign_quotes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_purchase_campaigns_updated_at BEFORE UPDATE ON public.purchase_campaigns FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_radar_chamadas_upd BEFORE UPDATE ON public.radar_chamadas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_radar_perfil_upd BEFORE UPDATE ON public.radar_perfil FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_radar_produtos_upd BEFORE UPDATE ON public.radar_produtos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_training_videos_upd BEFORE UPDATE ON public.training_videos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_validate_purchase_campaign_dates BEFORE INSERT OR UPDATE ON public.purchase_campaigns FOR EACH ROW EXECUTE FUNCTION public.validate_purchase_campaign_dates();

CREATE TRIGGER trigger_update_contract_product_usage AFTER INSERT OR DELETE OR UPDATE ON public.production_contract_links FOR EACH ROW EXECUTE FUNCTION public.update_contract_product_usage();

CREATE TRIGGER trigger_update_stock_after_movement AFTER INSERT OR DELETE ON public.stock_movements FOR EACH ROW EXECUTE FUNCTION public.update_stock_after_movement();

CREATE TRIGGER update_accounts_payable_updated_at BEFORE UPDATE ON public.accounts_payable FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_accounts_receivable_updated_at BEFORE UPDATE ON public.accounts_receivable FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_client_delivery_requests_updated_at BEFORE UPDATE ON public.client_delivery_requests FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_contract_product_members_updated_at BEFORE UPDATE ON public.contract_product_members FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_contract_products_updated_at BEFORE UPDATE ON public.contract_products FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_contracts_updated_at BEFORE UPDATE ON public.contracts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_cooperative_quota_payments_updated_at BEFORE UPDATE ON public.cooperative_quota_payments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_delivery_points_updated_at BEFORE UPDATE ON public.delivery_points FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_delivery_routes_out_updated_at BEFORE UPDATE ON public.delivery_routes_out FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_delivery_routes_updated_at BEFORE UPDATE ON public.delivery_routes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_drivers_updated_at BEFORE UPDATE ON public.drivers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_expense_types_updated_at BEFORE UPDATE ON public.expense_types FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_external_users_updated_at BEFORE UPDATE ON public.external_users FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_government_entities_updated_at BEFORE UPDATE ON public.government_entities FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_marketplace_offers_updated_at BEFORE UPDATE ON public.marketplace_offers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_member_cashflow_entries_updated_at BEFORE UPDATE ON public.member_cashflow_entries FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_member_production_plan_updated_at BEFORE UPDATE ON public.member_production_plan FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_member_profile_updates_updated_at BEFORE UPDATE ON public.member_profile_updates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_nfe_destinatarios_updated_at BEFORE UPDATE ON public.nfe_destinatarios FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_nfe_document_items_updated_at BEFORE UPDATE ON public.nfe_document_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_nfe_documents_updated_at BEFORE UPDATE ON public.nfe_documents FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_organization_nfe_configs_updated_at BEFORE UPDATE ON public.organization_nfe_configs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_producer_limits_updated_at BEFORE UPDATE ON public.producer_limits FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_producer_program_limits_updated_at BEFORE UPDATE ON public.producer_program_limits FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_production_contract_links_updated_at BEFORE UPDATE ON public.production_contract_links FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_revenue_types_updated_at BEFORE UPDATE ON public.revenue_types FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_shopping_cart_updated_at BEFORE UPDATE ON public.shopping_cart FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_stock_after_movement_trigger AFTER INSERT OR DELETE ON public.stock_movements FOR EACH ROW EXECUTE FUNCTION public.update_stock_after_movement();

CREATE TRIGGER update_stock_items_updated_at BEFORE UPDATE ON public.stock_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_stock_movements_updated_at BEFORE UPDATE ON public.stock_movements FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_store_products_updated_at BEFORE UPDATE ON public.store_products FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_stores_updated_at BEFORE UPDATE ON public.stores FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_user_permissions_updated_at BEFORE UPDATE ON public.user_permissions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_user_roles_updated_at BEFORE UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_vehicles_updated_at BEFORE UPDATE ON public.vehicles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER validate_organization_slug_trg BEFORE INSERT OR UPDATE OF slug ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.validate_organization_slug();

ALTER TABLE ONLY public.accounts_payable
    ADD CONSTRAINT accounts_payable_bank_account_id_fkey FOREIGN KEY (bank_account_id) REFERENCES public.bank_accounts(id);

ALTER TABLE ONLY public.accounts_payable
    ADD CONSTRAINT accounts_payable_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.accounts_payable
    ADD CONSTRAINT accounts_payable_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.accounts_receivable
    ADD CONSTRAINT accounts_receivable_bank_account_id_fkey FOREIGN KEY (bank_account_id) REFERENCES public.bank_accounts(id);

ALTER TABLE ONLY public.accounts_receivable
    ADD CONSTRAINT accounts_receivable_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.accounts_receivable
    ADD CONSTRAINT accounts_receivable_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.api_usage_log
    ADD CONSTRAINT api_usage_log_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.bank_accounts
    ADD CONSTRAINT bank_accounts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.bank_accounts
    ADD CONSTRAINT bank_accounts_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.bank_reconciliation
    ADD CONSTRAINT bank_reconciliation_bank_account_id_fkey FOREIGN KEY (bank_account_id) REFERENCES public.bank_accounts(id);

ALTER TABLE ONLY public.campanhas_disparo
    ADD CONSTRAINT campanhas_disparo_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.cash_inflows
    ADD CONSTRAINT cash_inflows_bank_account_id_fkey FOREIGN KEY (bank_account_id) REFERENCES public.bank_accounts(id);

ALTER TABLE ONLY public.cash_inflows
    ADD CONSTRAINT cash_inflows_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id);

ALTER TABLE ONLY public.cash_inflows
    ADD CONSTRAINT cash_inflows_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.cash_inflows
    ADD CONSTRAINT cash_inflows_organization_ref_id_fkey FOREIGN KEY (organization_ref_id) REFERENCES public.member_organizations(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.cash_inflows
    ADD CONSTRAINT cash_inflows_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.cash_inflows
    ADD CONSTRAINT cash_inflows_revenue_type_id_fkey FOREIGN KEY (revenue_type_id) REFERENCES public.revenue_types(id);

ALTER TABLE ONLY public.cash_outflows
    ADD CONSTRAINT cash_outflows_bank_account_id_fkey FOREIGN KEY (bank_account_id) REFERENCES public.bank_accounts(id);

ALTER TABLE ONLY public.cash_outflows
    ADD CONSTRAINT cash_outflows_expense_type_id_fkey FOREIGN KEY (expense_type_id) REFERENCES public.expense_types(id);

ALTER TABLE ONLY public.cash_outflows
    ADD CONSTRAINT cash_outflows_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id);

ALTER TABLE ONLY public.cash_outflows
    ADD CONSTRAINT cash_outflows_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.cash_outflows
    ADD CONSTRAINT cash_outflows_organization_ref_id_fkey FOREIGN KEY (organization_ref_id) REFERENCES public.member_organizations(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.cash_outflows
    ADD CONSTRAINT cash_outflows_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.cashflow_attachments
    ADD CONSTRAINT cashflow_attachments_inflow_id_fkey FOREIGN KEY (inflow_id) REFERENCES public.cash_inflows(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.cashflow_attachments
    ADD CONSTRAINT cashflow_attachments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.cashflow_attachments
    ADD CONSTRAINT cashflow_attachments_outflow_id_fkey FOREIGN KEY (outflow_id) REFERENCES public.cash_outflows(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.catalogo_config
    ADD CONSTRAINT catalogo_config_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.chatbot_agents
    ADD CONSTRAINT chatbot_agents_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.client_delivery_request_items
    ADD CONSTRAINT client_delivery_request_items_contract_product_id_fkey FOREIGN KEY (contract_product_id) REFERENCES public.contract_products(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.client_delivery_request_items
    ADD CONSTRAINT client_delivery_request_items_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.client_delivery_requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_delivery_requests
    ADD CONSTRAINT client_delivery_requests_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_delivery_requests
    ADD CONSTRAINT client_delivery_requests_delivery_route_out_id_fkey FOREIGN KEY (delivery_route_out_id) REFERENCES public.delivery_routes_out(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.client_menu_items
    ADD CONSTRAINT client_menu_items_contract_product_id_fkey FOREIGN KEY (contract_product_id) REFERENCES public.contract_products(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_menu_items
    ADD CONSTRAINT client_menu_items_menu_id_fkey FOREIGN KEY (menu_id) REFERENCES public.client_menus(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_menus
    ADD CONSTRAINT client_menus_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_notifications
    ADD CONSTRAINT client_notifications_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_push_tokens
    ADD CONSTRAINT client_push_tokens_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_stock_movements
    ADD CONSTRAINT client_stock_movements_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_stock_movements
    ADD CONSTRAINT client_stock_movements_contract_product_id_fkey FOREIGN KEY (contract_product_id) REFERENCES public.contract_products(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_stock_settings
    ADD CONSTRAINT client_stock_settings_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_stock_settings
    ADD CONSTRAINT client_stock_settings_contract_product_id_fkey FOREIGN KEY (contract_product_id) REFERENCES public.contract_products(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.communities
    ADD CONSTRAINT communities_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.contract_product_members
    ADD CONSTRAINT contract_product_members_contract_product_id_fkey FOREIGN KEY (contract_product_id) REFERENCES public.contract_products(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_product_members
    ADD CONSTRAINT contract_product_members_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_product_members
    ADD CONSTRAINT contract_product_members_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.contract_products
    ADD CONSTRAINT contract_products_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_products
    ADD CONSTRAINT contract_products_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT contracts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.conversas_whatsapp
    ADD CONSTRAINT conversas_whatsapp_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.cooperative_documents
    ADD CONSTRAINT cooperative_documents_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);

ALTER TABLE ONLY public.cooperative_documents
    ADD CONSTRAINT cooperative_documents_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.cooperative_participation
    ADD CONSTRAINT cooperative_participation_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.cooperative_participation
    ADD CONSTRAINT cooperative_participation_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.cooperative_quota_payments
    ADD CONSTRAINT cooperative_quota_payments_cash_inflow_id_fkey FOREIGN KEY (cash_inflow_id) REFERENCES public.cash_inflows(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.cooperative_quota_payments
    ADD CONSTRAINT cooperative_quota_payments_cooperative_participation_id_fkey FOREIGN KEY (cooperative_participation_id) REFERENCES public.cooperative_participation(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.cooperative_quota_payments
    ADD CONSTRAINT cooperative_quota_payments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.crm_leads
    ADD CONSTRAINT crm_leads_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.crops
    ADD CONSTRAINT crops_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id);

ALTER TABLE ONLY public.crops
    ADD CONSTRAINT crops_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.delivery_points
    ADD CONSTRAINT delivery_points_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.delivery_points
    ADD CONSTRAINT delivery_points_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.delivery_route_items
    ADD CONSTRAINT delivery_route_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.delivery_routes
    ADD CONSTRAINT delivery_routes_destination_center_id_fkey FOREIGN KEY (destination_center_id) REFERENCES public.distribution_centers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.delivery_routes
    ADD CONSTRAINT delivery_routes_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES public.drivers(id);

ALTER TABLE ONLY public.delivery_routes
    ADD CONSTRAINT delivery_routes_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.delivery_routes
    ADD CONSTRAINT delivery_routes_origin_center_id_fkey FOREIGN KEY (origin_center_id) REFERENCES public.distribution_centers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.delivery_routes_out
    ADD CONSTRAINT delivery_routes_out_destination_center_id_fkey FOREIGN KEY (destination_center_id) REFERENCES public.distribution_centers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.delivery_routes_out
    ADD CONSTRAINT delivery_routes_out_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.delivery_routes_out
    ADD CONSTRAINT delivery_routes_out_origin_center_id_fkey FOREIGN KEY (origin_center_id) REFERENCES public.distribution_centers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.delivery_routes
    ADD CONSTRAINT delivery_routes_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id);

ALTER TABLE ONLY public.disparo_mensagens
    ADD CONSTRAINT disparo_mensagens_campanha_id_fkey FOREIGN KEY (campanha_id) REFERENCES public.campanhas_disparo(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.disparo_mensagens
    ADD CONSTRAINT disparo_mensagens_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.distribution_centers
    ADD CONSTRAINT distribution_centers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT drivers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.expense_types
    ADD CONSTRAINT expense_types_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.external_users
    ADD CONSTRAINT external_users_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_products
    ADD CONSTRAINT fk_contract_products_contract FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.cooperative_participation
    ADD CONSTRAINT fk_cooperative_participation_member FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.crops
    ADD CONSTRAINT fk_crops_member FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.delivery_points
    ADD CONSTRAINT fk_delivery_points_contract FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.delivery_routes
    ADD CONSTRAINT fk_delivery_routes_driver FOREIGN KEY (driver_id) REFERENCES public.drivers(id);

ALTER TABLE ONLY public.delivery_routes
    ADD CONSTRAINT fk_delivery_routes_vehicle FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id);

ALTER TABLE ONLY public.land_information
    ADD CONSTRAINT fk_land_information_member FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_documents
    ADD CONSTRAINT fk_member_documents_member FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_production
    ADD CONSTRAINT fk_member_production_member FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.members
    ADD CONSTRAINT fk_members_community FOREIGN KEY (community_id) REFERENCES public.communities(id);

ALTER TABLE ONLY public.members
    ADD CONSTRAINT fk_members_project FOREIGN KEY (project_id) REFERENCES public.projects(id);

ALTER TABLE ONLY public.paa_contracts
    ADD CONSTRAINT fk_paa_contracts_production FOREIGN KEY (production_id) REFERENCES public.member_production(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.production_contract_links
    ADD CONSTRAINT fk_production_contract_links_contract_product FOREIGN KEY (contract_product_id) REFERENCES public.contract_products(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.production_contract_links
    ADD CONSTRAINT fk_production_contract_links_production FOREIGN KEY (production_id) REFERENCES public.member_production(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.production_delivery
    ADD CONSTRAINT fk_production_delivery_contract FOREIGN KEY (contract_id) REFERENCES public.paa_contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.production_delivery
    ADD CONSTRAINT fk_production_delivery_driver FOREIGN KEY (driver_id) REFERENCES public.drivers(id);

ALTER TABLE ONLY public.production_delivery
    ADD CONSTRAINT fk_production_delivery_point FOREIGN KEY (delivery_point_id) REFERENCES public.delivery_points(id);

ALTER TABLE ONLY public.production_delivery
    ADD CONSTRAINT fk_production_delivery_vehicle FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id);

ALTER TABLE ONLY public.production_payments
    ADD CONSTRAINT fk_production_payments_production FOREIGN KEY (production_id) REFERENCES public.member_production(id);

ALTER TABLE ONLY public.production_payments
    ADD CONSTRAINT fk_production_payments_route FOREIGN KEY (route_id) REFERENCES public.delivery_routes(id);

ALTER TABLE ONLY public.route_productions
    ADD CONSTRAINT fk_route_productions_production FOREIGN KEY (production_id) REFERENCES public.member_production(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.route_productions
    ADD CONSTRAINT fk_route_productions_route FOREIGN KEY (route_id) REFERENCES public.delivery_routes(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.government_entities
    ADD CONSTRAINT government_entities_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.id_card_settings
    ADD CONSTRAINT id_card_settings_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.land_information
    ADD CONSTRAINT land_information_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.land_information
    ADD CONSTRAINT land_information_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.lead_interacoes
    ADD CONSTRAINT lead_interacoes_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.crm_leads(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.lead_interacoes
    ADD CONSTRAINT lead_interacoes_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.lead_mensagens_enviadas
    ADD CONSTRAINT lead_mensagens_enviadas_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.crm_leads(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.lead_mensagens_enviadas
    ADD CONSTRAINT lead_mensagens_enviadas_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.lead_mensagens_enviadas
    ADD CONSTRAINT lead_mensagens_enviadas_texto_id_fkey FOREIGN KEY (texto_id) REFERENCES public.textos_prospeccao(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.member_dependents
    ADD CONSTRAINT member_dependents_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_dependents
    ADD CONSTRAINT member_dependents_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.member_documents
    ADD CONSTRAINT member_documents_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_documents
    ADD CONSTRAINT member_documents_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.member_notifications
    ADD CONSTRAINT member_notifications_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_notifications
    ADD CONSTRAINT member_notifications_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_organizations
    ADD CONSTRAINT member_organizations_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.member_payments
    ADD CONSTRAINT member_payments_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id);

ALTER TABLE ONLY public.member_payments
    ADD CONSTRAINT member_payments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.member_payments
    ADD CONSTRAINT member_payments_production_id_fkey FOREIGN KEY (production_id) REFERENCES public.member_production(id);

ALTER TABLE ONLY public.member_payments
    ADD CONSTRAINT member_payments_route_id_fkey FOREIGN KEY (route_id) REFERENCES public.delivery_routes(id);

ALTER TABLE ONLY public.member_production
    ADD CONSTRAINT member_production_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id);

ALTER TABLE ONLY public.member_production
    ADD CONSTRAINT member_production_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.member_production_plan
    ADD CONSTRAINT member_production_plan_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_production_plan
    ADD CONSTRAINT member_production_plan_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_profile_updates
    ADD CONSTRAINT member_profile_updates_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_push_tokens
    ADD CONSTRAINT member_push_tokens_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_push_tokens
    ADD CONSTRAINT member_push_tokens_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_spouses
    ADD CONSTRAINT member_spouses_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member_spouses
    ADD CONSTRAINT member_spouses_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_community_id_fkey FOREIGN KEY (community_id) REFERENCES public.communities(id);

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_organization_ref_id_fkey FOREIGN KEY (organization_ref_id) REFERENCES public.member_organizations(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id);

ALTER TABLE ONLY public.nfe_destinatarios
    ADD CONSTRAINT nfe_destinatarios_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.nfe_document_items
    ADD CONSTRAINT nfe_document_items_nfe_document_id_fkey FOREIGN KEY (nfe_document_id) REFERENCES public.nfe_documents(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.nfe_document_items
    ADD CONSTRAINT nfe_document_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.nfe_document_items
    ADD CONSTRAINT nfe_document_items_store_product_id_fkey FOREIGN KEY (store_product_id) REFERENCES public.store_products(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.nfe_documents
    ADD CONSTRAINT nfe_documents_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(user_id) ON DELETE SET NULL;

ALTER TABLE ONLY public.nfe_documents
    ADD CONSTRAINT nfe_documents_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.nfe_webhook_logs
    ADD CONSTRAINT nfe_webhook_logs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.notification_campaigns
    ADD CONSTRAINT notification_campaigns_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.organization_api_limits
    ADD CONSTRAINT organization_api_limits_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.organization_nfe_configs
    ADD CONSTRAINT organization_nfe_configs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.paa_contracts
    ADD CONSTRAINT paa_contracts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.paa_contracts
    ADD CONSTRAINT paa_contracts_production_id_fkey FOREIGN KEY (production_id) REFERENCES public.member_production(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pedidos_catalogo
    ADD CONSTRAINT pedidos_catalogo_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.pedidos_whatsapp
    ADD CONSTRAINT pedidos_whatsapp_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.pnae_contratos
    ADD CONSTRAINT pnae_contratos_cooperativa_id_fkey FOREIGN KEY (cooperativa_id) REFERENCES public.pnae_cooperativas(id);

ALTER TABLE ONLY public.pnae_contratos
    ADD CONSTRAINT pnae_contratos_edital_id_fkey FOREIGN KEY (edital_id) REFERENCES public.pnae_editais(id);

ALTER TABLE ONLY public.pnae_contratos
    ADD CONSTRAINT pnae_contratos_proposta_id_fkey FOREIGN KEY (proposta_id) REFERENCES public.pnae_propostas(id);

ALTER TABLE ONLY public.pnae_cooperativa_prefeitura
    ADD CONSTRAINT pnae_cooperativa_prefeitura_cooperativa_id_fkey FOREIGN KEY (cooperativa_id) REFERENCES public.pnae_cooperativas(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_cooperativa_prefeitura
    ADD CONSTRAINT pnae_cooperativa_prefeitura_prefeitura_id_fkey FOREIGN KEY (prefeitura_id) REFERENCES public.pnae_prefeituras(id);

ALTER TABLE ONLY public.pnae_cooperativas
    ADD CONSTRAINT pnae_cooperativas_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.pnae_cooperativas
    ADD CONSTRAINT pnae_cooperativas_prefeitura_id_fkey FOREIGN KEY (prefeitura_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.pnae_documentos
    ADD CONSTRAINT pnae_documentos_cooperativa_id_fkey FOREIGN KEY (cooperativa_id) REFERENCES public.pnae_cooperativas(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_editais
    ADD CONSTRAINT pnae_editais_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.pnae_edital_itens
    ADD CONSTRAINT pnae_edital_itens_edital_id_fkey FOREIGN KEY (edital_id) REFERENCES public.pnae_editais(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_entrega_itens
    ADD CONSTRAINT pnae_entrega_itens_contrato_id_fkey FOREIGN KEY (contrato_id) REFERENCES public.pnae_contratos(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_entrega_itens
    ADD CONSTRAINT pnae_entrega_itens_ponto_entrega_id_fkey FOREIGN KEY (ponto_entrega_id) REFERENCES public.pnae_pontos_entrega(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_entrega_itens
    ADD CONSTRAINT pnae_entrega_itens_proposta_item_id_fkey FOREIGN KEY (proposta_item_id) REFERENCES public.pnae_proposta_itens(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.pnae_entrega_itens
    ADD CONSTRAINT pnae_entrega_itens_registrado_por_fkey FOREIGN KEY (registrado_por) REFERENCES public.pnae_ponto_usuarios(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.pnae_entregas
    ADD CONSTRAINT pnae_entregas_contrato_id_fkey FOREIGN KEY (contrato_id) REFERENCES public.pnae_contratos(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_estoque_marketplace
    ADD CONSTRAINT pnae_estoque_marketplace_cooperativa_id_fkey FOREIGN KEY (cooperativa_id) REFERENCES public.pnae_cooperativas(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_homologacao_mensagens
    ADD CONSTRAINT pnae_homologacao_mensagens_cooperativa_id_fkey FOREIGN KEY (cooperativa_id) REFERENCES public.pnae_cooperativas(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_matriculas
    ADD CONSTRAINT pnae_matriculas_prefeitura_id_fkey FOREIGN KEY (prefeitura_id) REFERENCES public.pnae_prefeituras(id);

ALTER TABLE ONLY public.pnae_ponto_usuarios
    ADD CONSTRAINT pnae_ponto_usuarios_ponto_entrega_id_fkey FOREIGN KEY (ponto_entrega_id) REFERENCES public.pnae_pontos_entrega(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_ponto_usuarios
    ADD CONSTRAINT pnae_ponto_usuarios_prefeitura_id_fkey FOREIGN KEY (prefeitura_id) REFERENCES public.pnae_prefeituras(id);

ALTER TABLE ONLY public.pnae_pontos_entrega
    ADD CONSTRAINT pnae_pontos_entrega_prefeitura_id_fkey FOREIGN KEY (prefeitura_id) REFERENCES public.pnae_prefeituras(id);

ALTER TABLE ONLY public.pnae_proposta_documentos
    ADD CONSTRAINT pnae_proposta_documentos_proposta_id_fkey FOREIGN KEY (proposta_id) REFERENCES public.pnae_propostas(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_proposta_itens
    ADD CONSTRAINT pnae_proposta_itens_edital_item_id_fkey FOREIGN KEY (edital_item_id) REFERENCES public.pnae_edital_itens(id);

ALTER TABLE ONLY public.pnae_proposta_itens
    ADD CONSTRAINT pnae_proposta_itens_proposta_id_fkey FOREIGN KEY (proposta_id) REFERENCES public.pnae_propostas(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_propostas
    ADD CONSTRAINT pnae_propostas_cooperativa_id_fkey FOREIGN KEY (cooperativa_id) REFERENCES public.pnae_cooperativas(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_propostas
    ADD CONSTRAINT pnae_propostas_edital_id_fkey FOREIGN KEY (edital_id) REFERENCES public.pnae_editais(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_termos_compromisso
    ADD CONSTRAINT pnae_termos_compromisso_prefeitura_id_fkey FOREIGN KEY (prefeitura_id) REFERENCES public.pnae_prefeituras(id);

ALTER TABLE ONLY public.pnae_tomada_preco_itens
    ADD CONSTRAINT pnae_tomada_preco_itens_tomada_preco_id_fkey FOREIGN KEY (tomada_preco_id) REFERENCES public.pnae_tomada_precos(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_tomada_preco_respostas
    ADD CONSTRAINT pnae_tomada_preco_respostas_cooperativa_id_fkey FOREIGN KEY (cooperativa_id) REFERENCES public.pnae_cooperativas(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_tomada_preco_respostas
    ADD CONSTRAINT pnae_tomada_preco_respostas_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.pnae_tomada_preco_itens(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_tomada_preco_respostas
    ADD CONSTRAINT pnae_tomada_preco_respostas_tomada_preco_id_fkey FOREIGN KEY (tomada_preco_id) REFERENCES public.pnae_tomada_precos(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.pnae_tomada_precos
    ADD CONSTRAINT pnae_tomada_precos_prefeitura_id_fkey FOREIGN KEY (prefeitura_id) REFERENCES public.pnae_prefeituras(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.pnae_usuarios
    ADD CONSTRAINT pnae_usuarios_prefeitura_id_fkey FOREIGN KEY (prefeitura_id) REFERENCES public.pnae_prefeituras(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.producer_limits
    ADD CONSTRAINT producer_limits_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.producer_program_limits
    ADD CONSTRAINT producer_program_limits_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.production_contract_links
    ADD CONSTRAINT production_contract_links_contract_product_id_fkey FOREIGN KEY (contract_product_id) REFERENCES public.contract_products(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.production_contract_links
    ADD CONSTRAINT production_contract_links_delivery_route_out_id_fkey FOREIGN KEY (delivery_route_out_id) REFERENCES public.delivery_routes_out(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.production_contract_links
    ADD CONSTRAINT production_contract_links_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.production_contract_links
    ADD CONSTRAINT production_contract_links_production_id_fkey FOREIGN KEY (production_id) REFERENCES public.member_production(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.production_contract_links
    ADD CONSTRAINT production_contract_links_stock_item_id_fkey FOREIGN KEY (stock_item_id) REFERENCES public.stock_items(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.production_delivery
    ADD CONSTRAINT production_delivery_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.paa_contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.production_delivery
    ADD CONSTRAINT production_delivery_delivery_point_id_fkey FOREIGN KEY (delivery_point_id) REFERENCES public.delivery_points(id);

ALTER TABLE ONLY public.production_delivery
    ADD CONSTRAINT production_delivery_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES public.drivers(id);

ALTER TABLE ONLY public.production_delivery
    ADD CONSTRAINT production_delivery_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id);

ALTER TABLE ONLY public.production_payments
    ADD CONSTRAINT production_payments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.prospeccao_campanhas
    ADD CONSTRAINT prospeccao_campanhas_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.prospeccao_credits
    ADD CONSTRAINT prospeccao_credits_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.purchase_campaign_adhesions
    ADD CONSTRAINT purchase_campaign_adhesions_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.purchase_campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.purchase_campaign_adhesions
    ADD CONSTRAINT purchase_campaign_adhesions_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.purchase_campaign_adhesions
    ADD CONSTRAINT purchase_campaign_adhesions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.purchase_campaign_quotes
    ADD CONSTRAINT purchase_campaign_quotes_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.purchase_campaigns(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.purchase_campaign_quotes
    ADD CONSTRAINT purchase_campaign_quotes_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.purchase_campaigns
    ADD CONSTRAINT purchase_campaigns_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.radar_chamada_versoes
    ADD CONSTRAINT radar_chamada_versoes_chamada_id_fkey FOREIGN KEY (chamada_id) REFERENCES public.radar_chamadas(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.radar_chamada_versoes
    ADD CONSTRAINT radar_chamada_versoes_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.radar_chamadas
    ADD CONSTRAINT radar_chamadas_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.radar_execucoes
    ADD CONSTRAINT radar_execucoes_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.radar_fontes
    ADD CONSTRAINT radar_fontes_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.radar_perfil
    ADD CONSTRAINT radar_perfil_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.radar_produtos
    ADD CONSTRAINT radar_produtos_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.recurring_transactions
    ADD CONSTRAINT recurring_transactions_bank_account_id_fkey FOREIGN KEY (bank_account_id) REFERENCES public.bank_accounts(id);

ALTER TABLE ONLY public.recurring_transactions
    ADD CONSTRAINT recurring_transactions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.recurring_transactions
    ADD CONSTRAINT recurring_transactions_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.revenue_types
    ADD CONSTRAINT revenue_types_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.route_productions
    ADD CONSTRAINT route_productions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.route_productions
    ADD CONSTRAINT route_productions_production_id_fkey FOREIGN KEY (production_id) REFERENCES public.member_production(id);

ALTER TABLE ONLY public.route_productions
    ADD CONSTRAINT route_productions_route_id_fkey FOREIGN KEY (route_id) REFERENCES public.delivery_routes(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.shopping_cart
    ADD CONSTRAINT shopping_cart_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.stock_items
    ADD CONSTRAINT stock_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.store_products(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.store_products
    ADD CONSTRAINT store_products_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.store_products
    ADD CONSTRAINT store_products_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT stores_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.tabela_frete
    ADD CONSTRAINT tabela_frete_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.textos_prospeccao
    ADD CONSTRAINT textos_prospeccao_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.user_organizations
    ADD CONSTRAINT user_organizations_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_organizations
    ADD CONSTRAINT user_organizations_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT vehicles_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.whatsapp_instances
    ADD CONSTRAINT whatsapp_instances_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

ALTER TABLE ONLY public.whatsapp_messages
    ADD CONSTRAINT whatsapp_messages_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id);

CREATE POLICY "Admin altera perfis da cooperativa" ON public.profiles FOR UPDATE TO authenticated USING (public.shares_org_with(user_id, 'admin'::public.org_role)) WITH CHECK (public.shares_org_with(user_id, 'admin'::public.org_role));

CREATE POLICY "Admin altera vínculos" ON public.user_organizations FOR UPDATE TO authenticated USING (public.has_org_role(organization_id, 'admin'::public.org_role)) WITH CHECK (public.has_org_role(organization_id, 'admin'::public.org_role));

CREATE POLICY "Admin exclui papéis" ON public.user_roles FOR DELETE TO authenticated USING (((role <> 'system_manager'::public.app_role) AND public.shares_org_with(user_id, 'admin'::public.org_role)));

CREATE POLICY "Admin exclui vínculos" ON public.user_organizations FOR DELETE TO authenticated USING (public.has_org_role(organization_id, 'admin'::public.org_role));

CREATE POLICY "Admin gerencia clientes do contrato" ON public.external_users TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.contracts c
  WHERE ((c.id = external_users.contract_id) AND public.has_org_role(c.organization_id, 'admin'::public.org_role))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.contracts c
  WHERE ((c.id = external_users.contract_id) AND public.has_org_role(c.organization_id, 'admin'::public.org_role)))));

CREATE POLICY "Admin inclui vínculos" ON public.user_organizations FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, 'admin'::public.org_role));

CREATE POLICY "Admin vê papéis da cooperativa" ON public.user_roles FOR SELECT TO authenticated USING (public.shares_org_with(user_id, 'admin'::public.org_role));

CREATE POLICY "Admins can delete id_card_settings" ON public.id_card_settings FOR DELETE TO authenticated USING (public.has_org_role(organization_id, 'admin'::public.org_role));

CREATE POLICY "Admins can insert id_card_settings" ON public.id_card_settings FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, 'admin'::public.org_role));

CREATE POLICY "Admins can update id_card_settings" ON public.id_card_settings FOR UPDATE TO authenticated USING (public.has_org_role(organization_id, 'admin'::public.org_role)) WITH CHECK (public.has_org_role(organization_id, 'admin'::public.org_role));

CREATE POLICY "Altera papéis permitidos" ON public.user_roles FOR UPDATE TO authenticated USING (public.can_set_role(user_id, role)) WITH CHECK (public.can_set_role(user_id, role));

CREATE POLICY "Apenas admins da organização podem gerenciar configuração N" ON public.organization_nfe_configs TO authenticated USING (public.has_org_role(organization_id, 'manager'::public.org_role)) WITH CHECK (public.has_org_role(organization_id, 'manager'::public.org_role));

CREATE POLICY "Apenas admins e managers podem criar/editar NFe" ON public.nfe_documents TO authenticated USING (public.has_org_role(organization_id, 'manager'::public.org_role)) WITH CHECK (public.has_org_role(organization_id, 'manager'::public.org_role));

CREATE POLICY "Apenas admins e managers podem gerenciar itens de NFe" ON public.nfe_document_items TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.nfe_documents d
  WHERE ((d.id = nfe_document_items.nfe_document_id) AND public.has_org_role(d.organization_id, 'manager'::public.org_role))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.nfe_documents d
  WHERE ((d.id = nfe_document_items.nfe_document_id) AND public.has_org_role(d.organization_id, 'manager'::public.org_role)))));

CREATE POLICY "Apenas admins e managers podem ler logs de webhook NFe" ON public.nfe_webhook_logs FOR SELECT TO authenticated USING (public.has_org_role(organization_id, 'manager'::public.org_role));

CREATE POLICY "Catálogo público" ON public.catalogo_config FOR SELECT TO anon USING (ativo);

CREATE POLICY "Catálogo público: endereço" ON public.organizations FOR SELECT TO anon USING ((is_active AND public.catalog_is_open(id)));

CREATE POLICY "Catálogo público: frete" ON public.tabela_frete FOR SELECT TO anon USING ((ativo AND public.catalog_is_open(organization_id)));

CREATE POLICY "Catálogo público: pedido" ON public.pedidos_catalogo FOR INSERT TO anon, authenticated WITH CHECK (((status = 'pendente'::text) AND public.catalog_is_open(organization_id)));

CREATE POLICY "Catálogo público: produtos" ON public.products FOR SELECT TO anon USING ((is_active AND disponivel_catalogo AND public.catalog_is_open(organization_id)));

CREATE POLICY "Cooperativa gerencia" ON public.accounts_payable TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.accounts_receivable TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.bank_accounts TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.bank_reconciliation TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.bank_accounts b
  WHERE ((b.id = bank_reconciliation.bank_account_id) AND public.user_has_org_access(b.organization_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.bank_accounts b
  WHERE ((b.id = bank_reconciliation.bank_account_id) AND public.user_has_org_access(b.organization_id)))));

CREATE POLICY "Cooperativa gerencia" ON public.campanhas_disparo TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.cash_inflows TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.cash_outflows TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.cashflow_attachments TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.catalogo_config TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.chatbot_agents TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.client_notifications TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.communities TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.contract_product_members TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.contract_products TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.contracts TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.conversas_whatsapp TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.cooperative_participation TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.cooperative_quota_payments TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.crm_leads TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.crops TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.delivery_points TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.delivery_route_items TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.delivery_routes TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.delivery_routes_out TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.disparo_mensagens TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.distribution_centers TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.drivers TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.expense_types TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.government_entities TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.land_information TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.lead_mensagens_enviadas TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.member_cashflow_entries TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.member_dependents TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.member_documents TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.member_organizations TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.member_payments TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.member_production TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.member_spouses TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.members TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.paa_contracts TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.pedidos_catalogo TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.pedidos_whatsapp TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.producer_limits TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.producer_program_limits TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.production_contract_links TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.production_delivery TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.contracts c
  WHERE ((c.id = production_delivery.contract_id) AND public.user_has_org_access(c.organization_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.contracts c
  WHERE ((c.id = production_delivery.contract_id) AND public.user_has_org_access(c.organization_id)))));

CREATE POLICY "Cooperativa gerencia" ON public.production_payments TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.products TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.projects TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.prospeccao_credits TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.recurring_transactions TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.revenue_types TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.route_productions TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.shopping_cart TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.stock_items TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.stock_movements TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.store_products TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.stores TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.tabela_frete TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.textos_prospeccao TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.vehicles TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.whatsapp_instances TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cooperativa gerencia" ON public.whatsapp_messages TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Cria o próprio perfil comum" ON public.profiles FOR INSERT TO authenticated WITH CHECK (((user_id = auth.uid()) AND ((role)::text = 'user'::text) AND (organization_id IS NULL)));

CREATE POLICY "Edge Functions podem inserir logs de webhook NFe" ON public.nfe_webhook_logs FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, 'manager'::public.org_role));

CREATE POLICY "External users can view contract productions" ON public.member_production FOR SELECT USING ((public.has_role(auth.uid(), 'external'::public.app_role) AND (member_id IN ( SELECT get_user_contract_producers.member_id
   FROM public.get_user_contract_producers(auth.uid()) get_user_contract_producers(member_id))) AND ((status)::text = 'pending'::text) AND ((acceptance_deadline IS NULL) OR (acceptance_deadline >= CURRENT_DATE))));

CREATE POLICY "External users can view org delivery points" ON public.delivery_points FOR SELECT TO authenticated USING ((organization_id = ( SELECT c.organization_id
   FROM public.contracts c
  WHERE (c.id = public.get_user_contract(auth.uid())))));

CREATE POLICY "External users can view org stock items" ON public.stock_items FOR SELECT TO authenticated USING ((organization_id = ( SELECT c.organization_id
   FROM public.contracts c
  WHERE (c.id = public.get_user_contract(auth.uid())))));

CREATE POLICY "External users can view their contract" ON public.contracts FOR SELECT TO authenticated USING ((id = public.get_user_contract(auth.uid())));

CREATE POLICY "External users can view their contract products" ON public.contract_products FOR SELECT TO authenticated USING ((contract_id = public.get_user_contract(auth.uid())));

CREATE POLICY "External users can view their own record" ON public.external_users FOR SELECT USING ((user_id = auth.uid()));

CREATE POLICY "External users create own contract requests" ON public.client_delivery_requests FOR INSERT TO authenticated WITH CHECK (((contract_id = public.get_user_contract(auth.uid())) AND (requested_by = auth.uid()) AND (status = 'requested'::text)));

CREATE POLICY "External users create own request items" ON public.client_delivery_request_items FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM public.client_delivery_requests r
  WHERE ((r.id = client_delivery_request_items.request_id) AND (r.contract_id = public.get_user_contract(auth.uid())) AND (r.status = 'requested'::text)))));

CREATE POLICY "External users delete own pending request items" ON public.client_delivery_request_items FOR DELETE TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.client_delivery_requests r
  WHERE ((r.id = client_delivery_request_items.request_id) AND (r.contract_id = public.get_user_contract(auth.uid())) AND (r.status = 'requested'::text)))));

CREATE POLICY "External users update pending requests" ON public.client_delivery_requests FOR UPDATE TO authenticated USING (((contract_id = public.get_user_contract(auth.uid())) AND (status = 'requested'::text))) WITH CHECK (((contract_id = public.get_user_contract(auth.uid())) AND (status = ANY (ARRAY['requested'::text, 'cancelled'::text]))));

CREATE POLICY "External users view own contract requests" ON public.client_delivery_requests FOR SELECT TO authenticated USING ((contract_id = public.get_user_contract(auth.uid())));

CREATE POLICY "External users view own request items" ON public.client_delivery_request_items FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.client_delivery_requests r
  WHERE ((r.id = client_delivery_request_items.request_id) AND (r.contract_id = public.get_user_contract(auth.uid()))))));

CREATE POLICY "Inclui papéis permitidos" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (public.can_set_role(user_id, role));

CREATE POLICY "Members of org can view id_card_settings" ON public.id_card_settings FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Membros veem a cooperativa" ON public.organizations FOR SELECT TO authenticated USING (public.user_has_org_access(id));

CREATE POLICY "Org admins can delete cooperative_documents" ON public.cooperative_documents FOR DELETE TO authenticated USING (public.has_org_role(organization_id, 'admin'::public.org_role));

CREATE POLICY "Org admins can manage production plans" ON public.member_production_plan TO authenticated USING (public.has_org_role(organization_id, 'admin'::public.org_role)) WITH CHECK (public.has_org_role(organization_id, 'admin'::public.org_role));

CREATE POLICY "Org admins delete profiles of their org" ON public.profiles FOR DELETE TO authenticated USING (((organization_id IS NOT NULL) AND public.has_org_role(organization_id, 'admin'::public.org_role)));

CREATE POLICY "Org admins manage permissions of their org" ON public.user_permissions TO authenticated USING (public.can_manage_user_permissions(user_id)) WITH CHECK (public.can_manage_user_permissions(user_id));

CREATE POLICY "Org delete member_notifications" ON public.member_notifications FOR DELETE TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org delete notification_campaigns" ON public.notification_campaigns FOR DELETE TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org insert member_notifications" ON public.member_notifications FOR INSERT TO authenticated WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org insert notification_campaigns" ON public.notification_campaigns FOR INSERT TO authenticated WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org manage push tokens" ON public.member_push_tokens TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org managers can insert cooperative_documents" ON public.cooperative_documents FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, 'manager'::public.org_role));

CREATE POLICY "Org managers can update cooperative_documents" ON public.cooperative_documents FOR UPDATE TO authenticated USING (public.has_org_role(organization_id, 'manager'::public.org_role));

CREATE POLICY "Org members can delete destinatarios" ON public.nfe_destinatarios FOR DELETE TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org members can insert destinatarios" ON public.nfe_destinatarios FOR INSERT TO authenticated WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org members can update destinatarios" ON public.nfe_destinatarios FOR UPDATE TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org members can view cooperative_documents" ON public.cooperative_documents FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org members can view destinatarios" ON public.nfe_destinatarios FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org members can view production plans" ON public.member_production_plan FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org members manage adhesions" ON public.purchase_campaign_adhesions TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org members manage campaigns" ON public.purchase_campaigns TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org members manage quotes" ON public.purchase_campaign_quotes TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org update member_notifications" ON public.member_notifications FOR UPDATE TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org update notification_campaigns" ON public.notification_campaigns FOR UPDATE TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org users can delete profile updates" ON public.member_profile_updates FOR DELETE TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org users can review profile updates" ON public.member_profile_updates FOR UPDATE TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org users can view profile updates" ON public.member_profile_updates FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org users manage client request items" ON public.client_delivery_request_items TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.client_delivery_requests r
  WHERE ((r.id = client_delivery_request_items.request_id) AND public.user_has_org_access(r.organization_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.client_delivery_requests r
  WHERE ((r.id = client_delivery_request_items.request_id) AND public.user_has_org_access(r.organization_id)))));

CREATE POLICY "Org users manage client requests" ON public.client_delivery_requests TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org view member_notifications" ON public.member_notifications FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org view notification_campaigns" ON public.notification_campaigns FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org view push tokens" ON public.member_push_tokens FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Owners and admins can update their organization" ON public.organizations FOR UPDATE USING (public.has_org_role(id, 'admin'::public.org_role)) WITH CHECK (public.has_org_role(id, 'admin'::public.org_role));

CREATE POLICY "Service role full access plans" ON public.member_production_plan TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role manages member cashflow" ON public.member_cashflow_entries TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "System managers can delete memberships" ON public.user_organizations FOR DELETE TO authenticated USING (public.is_system_manager());

CREATE POLICY "System managers can delete organizations" ON public.organizations FOR DELETE TO authenticated USING (public.is_system_manager());

CREATE POLICY "System managers can delete roles" ON public.user_roles FOR DELETE TO authenticated USING (public.is_system_manager());

CREATE POLICY "System managers can insert memberships" ON public.user_organizations FOR INSERT TO authenticated WITH CHECK (public.is_system_manager());

CREATE POLICY "System managers can insert organizations" ON public.organizations FOR INSERT TO authenticated WITH CHECK (public.is_system_manager());

CREATE POLICY "System managers can insert roles" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (public.is_system_manager());

CREATE POLICY "System managers can update all profiles" ON public.profiles FOR UPDATE TO authenticated USING (public.is_system_manager()) WITH CHECK (public.is_system_manager());

CREATE POLICY "System managers can update memberships" ON public.user_organizations FOR UPDATE TO authenticated USING (public.is_system_manager()) WITH CHECK (public.is_system_manager());

CREATE POLICY "System managers can update organizations" ON public.organizations FOR UPDATE TO authenticated USING (public.is_system_manager()) WITH CHECK (public.is_system_manager());

CREATE POLICY "System managers can view all memberships" ON public.user_organizations FOR SELECT TO authenticated USING (public.is_system_manager());

CREATE POLICY "System managers can view all organizations" ON public.organizations FOR SELECT TO authenticated USING (public.is_system_manager());

CREATE POLICY "System managers can view all profiles" ON public.profiles FOR SELECT TO authenticated USING (public.is_system_manager());

CREATE POLICY "System managers can view all roles" ON public.user_roles FOR SELECT TO authenticated USING (public.is_system_manager());

CREATE POLICY "Tipos padrão" ON public.expense_types FOR SELECT TO authenticated USING ((organization_id IS NULL));

CREATE POLICY "Tipos padrão" ON public.revenue_types FOR SELECT TO authenticated USING ((organization_id IS NULL));

CREATE POLICY "Troca a cooperativa padrão" ON public.user_organizations FOR UPDATE TO authenticated USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));

CREATE POLICY "Users can view own permissions" ON public.user_permissions FOR SELECT TO authenticated USING ((user_id = auth.uid()));

CREATE POLICY "Users can view their own roles" ON public.user_roles FOR SELECT USING ((user_id = auth.uid()));

CREATE POLICY "Usuários da organização podem ler NFe" ON public.nfe_documents FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Usuários da organização podem ler configuração NFe" ON public.organization_nfe_configs FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "Usuários da organização podem ler itens de NFe" ON public.nfe_document_items FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.nfe_documents d
  WHERE ((d.id = nfe_document_items.nfe_document_id) AND public.user_has_org_access(d.organization_id)))));

CREATE POLICY "Vê os próprios vínculos" ON public.user_organizations FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR public.has_org_role(organization_id, 'admin'::public.org_role)));

CREATE POLICY "Vê perfis da cooperativa" ON public.profiles FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR public.shares_org_with(user_id)));

ALTER TABLE public.accounts_payable ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.accounts_receivable ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.api_usage_log ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.bank_reconciliation ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.campanhas_disparo ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cash_inflows ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cash_outflows ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cashflow_attachments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.catalogo_config ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.chatbot_agents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "client adds own stock" ON public.client_stock_movements FOR INSERT TO authenticated WITH CHECK ((contract_id = public.get_user_contract(auth.uid())));

CREATE POLICY "client manages menu items" ON public.client_menu_items TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.client_menus m
  WHERE ((m.id = client_menu_items.menu_id) AND (m.status = 'planejado'::text) AND (m.contract_id = public.get_user_contract(auth.uid())))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.client_menus m
  WHERE ((m.id = client_menu_items.menu_id) AND (m.status = 'planejado'::text) AND (m.contract_id = public.get_user_contract(auth.uid()))))));

CREATE POLICY "client manages menus" ON public.client_menus TO authenticated USING (((contract_id = public.get_user_contract(auth.uid())) AND (status = 'planejado'::text))) WITH CHECK (((contract_id = public.get_user_contract(auth.uid())) AND (status = 'planejado'::text)));

CREATE POLICY "client manages settings" ON public.client_stock_settings TO authenticated USING ((contract_id = public.get_user_contract(auth.uid()))) WITH CHECK ((contract_id = public.get_user_contract(auth.uid())));

CREATE POLICY "client marks read" ON public.client_notifications FOR UPDATE TO authenticated USING ((contract_id = public.get_user_contract(auth.uid()))) WITH CHECK ((contract_id = public.get_user_contract(auth.uid())));

CREATE POLICY "client reads notifications" ON public.client_notifications FOR SELECT TO authenticated USING ((contract_id = public.get_user_contract(auth.uid())));

CREATE POLICY "client reads own stock" ON public.client_stock_movements FOR SELECT TO authenticated USING (((contract_id = public.get_user_contract(auth.uid())) OR public.user_has_org_access(organization_id)));

ALTER TABLE public.client_delivery_request_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.client_delivery_requests ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.client_menu_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.client_menus ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.client_notifications ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.client_push_tokens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.client_stock_movements ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.client_stock_settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.contract_product_members ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.contract_products ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.conversas_whatsapp ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cooperative_documents ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cooperative_participation ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cooperative_quota_payments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.crm_leads ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.crops ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.delivery_points ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.delivery_route_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.delivery_routes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.delivery_routes_out ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.disparo_mensagens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.distribution_centers ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.expense_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "external sees own marketplace_contract" ON public.marketplace_contracts FOR SELECT TO authenticated USING ((contract_id = public.get_user_contract(auth.uid())));

ALTER TABLE public.external_users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "gestor gerencia limites" ON public.organization_api_limits TO authenticated USING (public.is_system_manager()) WITH CHECK (public.is_system_manager());

CREATE POLICY "gestor gerencia treinamentos" ON public.training_videos TO authenticated USING (public.is_system_manager()) WITH CHECK (public.is_system_manager());

CREATE POLICY "gestor ve uso" ON public.api_usage_log FOR SELECT TO authenticated USING (public.is_system_manager());

ALTER TABLE public.government_entities ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.id_card_settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.land_information ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.lead_interacoes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.lead_mensagens_enviadas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "logged users read municipios" ON public.radar_municipios FOR SELECT TO authenticated USING (true);

ALTER TABLE public.marketplace_contracts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.marketplace_offers ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.member_cashflow_entries ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.member_dependents ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.member_documents ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.member_notifications ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.member_organizations ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.member_payments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.member_production ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.member_production_plan ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.member_profile_updates ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.member_push_tokens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.member_spouses ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.nfe_destinatarios ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.nfe_document_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.nfe_documents ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.nfe_webhook_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.notification_campaigns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org manages marketplace_contracts" ON public.marketplace_contracts TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.contracts c
  WHERE ((c.id = marketplace_contracts.contract_id) AND public.user_has_org_access(c.organization_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.contracts c
  WHERE ((c.id = marketplace_contracts.contract_id) AND public.user_has_org_access(c.organization_id)))));

CREATE POLICY "org manages marketplace_offers" ON public.marketplace_offers TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.member_production mp
  WHERE ((mp.id = marketplace_offers.production_id) AND public.user_has_org_access(mp.organization_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.member_production mp
  WHERE ((mp.id = marketplace_offers.production_id) AND public.user_has_org_access(mp.organization_id)))));

CREATE POLICY "org members manage campanhas" ON public.prospeccao_campanhas TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "org members manage interacoes" ON public.lead_interacoes TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "org members manage radar_chamada_versoes" ON public.radar_chamada_versoes TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "org members manage radar_chamadas" ON public.radar_chamadas TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "org members manage radar_execucoes" ON public.radar_execucoes TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "org members manage radar_fontes" ON public.radar_fontes TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "org members manage radar_perfil" ON public.radar_perfil TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "org members manage radar_produtos" ON public.radar_produtos TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "org reads settings" ON public.client_stock_settings FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "org ve seu uso" ON public.api_usage_log FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

CREATE POLICY "org ve seus limites" ON public.organization_api_limits FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

ALTER TABLE public.organization_api_limits ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.organization_nfe_configs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own active client push tokens" ON public.client_push_tokens FOR SELECT TO authenticated USING (((user_id = auth.uid()) AND (contract_id = public.get_user_contract(auth.uid()))));

ALTER TABLE public.paa_contracts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pedidos_catalogo ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pedidos_whatsapp ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_configuracoes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_contratos ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_cooperativa_prefeitura ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_cooperativas ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_documentos ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_editais ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_edital_itens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_entrega_itens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_entregas ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_estoque_marketplace ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_homologacao_mensagens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_hub_alertas ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_lista_produtos ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_matriculas ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_ponto_usuarios ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_pontos_entrega ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_prefeituras ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_proposta_documentos ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_proposta_itens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_propostas ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_termos_compromisso ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_tomada_preco_itens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_tomada_preco_respostas ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_tomada_precos ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pnae_usuarios ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.producer_limits ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.producer_program_limits ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.production_contract_links ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.production_delivery ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.production_payments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.prospeccao_campanhas ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.prospeccao_credits ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.purchase_campaign_adhesions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.purchase_campaign_quotes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.purchase_campaigns ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.radar_chamada_versoes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.radar_chamadas ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.radar_cron_token ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.radar_execucoes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.radar_fontes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.radar_municipios ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.radar_perfil ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.radar_produtos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read menu items" ON public.client_menu_items FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.client_menus m
  WHERE ((m.id = client_menu_items.menu_id) AND ((m.contract_id = public.get_user_contract(auth.uid())) OR public.user_has_org_access(m.organization_id))))));

CREATE POLICY "read menus" ON public.client_menus FOR SELECT TO authenticated USING (((contract_id = public.get_user_contract(auth.uid())) OR public.user_has_org_access(organization_id)));

ALTER TABLE public.recurring_transactions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.revenue_types ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.route_productions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service role only" ON public.pnae_configuracoes TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_contratos TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_cooperativa_prefeitura TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_cooperativas TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_documentos TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_editais TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_edital_itens TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_entrega_itens TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_entregas TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_estoque_marketplace TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_homologacao_mensagens TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_hub_alertas TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_lista_produtos TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_matriculas TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_ponto_usuarios TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_pontos_entrega TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_prefeituras TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_proposta_documentos TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_proposta_itens TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_propostas TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_termos_compromisso TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_tomada_preco_itens TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_tomada_preco_respostas TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_tomada_precos TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role only" ON public.pnae_usuarios TO service_role USING (true) WITH CHECK (true);

ALTER TABLE public.shopping_cart ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.stock_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_products ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.tabela_frete ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.textos_prospeccao ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.training_videos ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.user_organizations ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.user_permissions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "usuarios veem publicados" ON public.training_videos FOR SELECT TO authenticated USING (is_published);

ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.whatsapp_instances ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON FUNCTION public.can_access_file(_bucket text, _name text, _owner text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_access_file(_bucket text, _name text, _owner text) TO authenticated;
GRANT ALL ON FUNCTION public.can_access_file(_bucket text, _name text, _owner text) TO service_role;

REVOKE ALL ON FUNCTION public.can_manage_user_permissions(_target uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_manage_user_permissions(_target uuid) TO authenticated;
GRANT ALL ON FUNCTION public.can_manage_user_permissions(_target uuid) TO service_role;

REVOKE ALL ON FUNCTION public.can_set_role(_target uuid, _role public.app_role) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_set_role(_target uuid, _role public.app_role) TO authenticated;
GRANT ALL ON FUNCTION public.can_set_role(_target uuid, _role public.app_role) TO service_role;

REVOKE ALL ON FUNCTION public.catalog_is_open(_org uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.catalog_is_open(_org uuid) TO authenticated;
GRANT ALL ON FUNCTION public.catalog_is_open(_org uuid) TO service_role;
GRANT ALL ON FUNCTION public.catalog_is_open(_org uuid) TO anon;

REVOKE ALL ON FUNCTION public.client_alert_change() FROM PUBLIC;
GRANT ALL ON FUNCTION public.client_alert_change() TO service_role;

REVOKE ALL ON FUNCTION public.client_delivery_stock_trigger() FROM PUBLIC;
GRANT ALL ON FUNCTION public.client_delivery_stock_trigger() TO service_role;

REVOKE ALL ON FUNCTION public.client_fill_org() FROM PUBLIC;
GRANT ALL ON FUNCTION public.client_fill_org() TO service_role;

REVOKE ALL ON FUNCTION public.client_notify_delivery() FROM PUBLIC;
GRANT ALL ON FUNCTION public.client_notify_delivery() TO service_role;

REVOKE ALL ON FUNCTION public.client_stock_guard() FROM PUBLIC;
GRANT ALL ON FUNCTION public.client_stock_guard() TO service_role;

REVOKE ALL ON FUNCTION public.create_stock_from_validated_production() FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_stock_from_validated_production() TO service_role;

REVOKE ALL ON FUNCTION public.dispatch_client_notification() FROM PUBLIC;
GRANT ALL ON FUNCTION public.dispatch_client_notification() TO service_role;

REVOKE ALL ON FUNCTION public.enforce_external_users_limit() FROM PUBLIC;
GRANT ALL ON FUNCTION public.enforce_external_users_limit() TO service_role;

REVOKE ALL ON FUNCTION public.ensure_single_default_org() FROM PUBLIC;
GRANT ALL ON FUNCTION public.ensure_single_default_org() TO service_role;

REVOKE ALL ON FUNCTION public.generate_client_alerts(_contract uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.generate_client_alerts(_contract uuid) TO service_role;

REVOKE ALL ON FUNCTION public.get_api_usage_summary(p_month text, p_org uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_api_usage_summary(p_month text, p_org uuid) TO authenticated;
GRANT ALL ON FUNCTION public.get_api_usage_summary(p_month text, p_org uuid) TO service_role;

REVOKE ALL ON FUNCTION public.get_available_quantity(contract_product_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_available_quantity(contract_product_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.get_available_quantity(contract_product_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.get_current_organization_id() FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_current_organization_id() TO authenticated;
GRANT ALL ON FUNCTION public.get_current_organization_id() TO service_role;

REVOKE ALL ON FUNCTION public.get_master_users_for_system_manager() FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_master_users_for_system_manager() TO authenticated;
GRANT ALL ON FUNCTION public.get_master_users_for_system_manager() TO service_role;

REVOKE ALL ON FUNCTION public.get_my_client_org_slug() FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_my_client_org_slug() TO authenticated;
GRANT ALL ON FUNCTION public.get_my_client_org_slug() TO service_role;

REVOKE ALL ON FUNCTION public.get_my_client_stock(_contract_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_my_client_stock(_contract_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.get_my_client_stock(_contract_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.get_my_contract_deliveries() FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_my_contract_deliveries() TO authenticated;
GRANT ALL ON FUNCTION public.get_my_contract_deliveries() TO service_role;

REVOKE ALL ON FUNCTION public.get_org_metrics(p_org uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_org_metrics(p_org uuid) TO authenticated;
GRANT ALL ON FUNCTION public.get_org_metrics(p_org uuid) TO service_role;

REVOKE ALL ON FUNCTION public.get_system_metrics() FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_system_metrics() TO authenticated;
GRANT ALL ON FUNCTION public.get_system_metrics() TO service_role;

REVOKE ALL ON FUNCTION public.get_user_contract(_user_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_user_contract(_user_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.get_user_contract(_user_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.get_user_contract_producers(_user_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_user_contract_producers(_user_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.get_user_contract_producers(_user_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.guard_user_organizations() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_user_organizations() TO service_role;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;
GRANT ALL ON FUNCTION public.handle_new_user() TO service_role;

REVOKE ALL ON FUNCTION public.has_org_role(org_id uuid, required_role public.org_role) FROM PUBLIC;
GRANT ALL ON FUNCTION public.has_org_role(org_id uuid, required_role public.org_role) TO authenticated;
GRANT ALL ON FUNCTION public.has_org_role(org_id uuid, required_role public.org_role) TO service_role;

REVOKE ALL ON FUNCTION public.has_role(_user_id uuid, _role public.app_role) FROM PUBLIC;
GRANT ALL ON FUNCTION public.has_role(_user_id uuid, _role public.app_role) TO authenticated;
GRANT ALL ON FUNCTION public.has_role(_user_id uuid, _role public.app_role) TO service_role;

REVOKE ALL ON FUNCTION public.is_admin_user() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_admin_user() TO authenticated;
GRANT ALL ON FUNCTION public.is_admin_user() TO service_role;

REVOKE ALL ON FUNCTION public.is_staff() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_staff() TO authenticated;
GRANT ALL ON FUNCTION public.is_staff() TO service_role;

REVOKE ALL ON FUNCTION public.is_system_manager() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_system_manager() TO authenticated;
GRANT ALL ON FUNCTION public.is_system_manager() TO service_role;

REVOKE ALL ON FUNCTION public.manage_client_inventory(_action text, _payload jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.manage_client_inventory(_action text, _payload jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.manage_client_inventory(_action text, _payload jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.notify_contract_product_member_linked() FROM PUBLIC;
GRANT ALL ON FUNCTION public.notify_contract_product_member_linked() TO service_role;

REVOKE ALL ON FUNCTION public.notify_cooperativas_tomada_preco() FROM PUBLIC;
GRANT ALL ON FUNCTION public.notify_cooperativas_tomada_preco() TO service_role;

REVOKE ALL ON FUNCTION public.notify_cooperative_document_inserted() FROM PUBLIC;
GRANT ALL ON FUNCTION public.notify_cooperative_document_inserted() TO service_role;

REVOKE ALL ON FUNCTION public.notify_purchase_campaign_open() FROM PUBLIC;
GRANT ALL ON FUNCTION public.notify_purchase_campaign_open() TO service_role;

REVOKE ALL ON FUNCTION public.notify_route_production_validated() FROM PUBLIC;
GRANT ALL ON FUNCTION public.notify_route_production_validated() TO service_role;

REVOKE ALL ON FUNCTION public.protect_organization_critical_fields() FROM PUBLIC;
GRANT ALL ON FUNCTION public.protect_organization_critical_fields() TO service_role;

REVOKE ALL ON FUNCTION public.serve_client_menu(_menu_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.serve_client_menu(_menu_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.shares_org_with(_target uuid, _min_role public.org_role) FROM PUBLIC;
GRANT ALL ON FUNCTION public.shares_org_with(_target uuid, _min_role public.org_role) TO authenticated;
GRANT ALL ON FUNCTION public.shares_org_with(_target uuid, _min_role public.org_role) TO service_role;

REVOKE ALL ON FUNCTION public.sync_admin_profile() FROM PUBLIC;
GRANT ALL ON FUNCTION public.sync_admin_profile() TO service_role;

REVOKE ALL ON FUNCTION public.sync_client_stock(_contract uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.sync_client_stock(_contract uuid) TO service_role;

REVOKE ALL ON FUNCTION public.system_manager_exists() FROM PUBLIC;
GRANT ALL ON FUNCTION public.system_manager_exists() TO authenticated;
GRANT ALL ON FUNCTION public.system_manager_exists() TO service_role;
GRANT ALL ON FUNCTION public.system_manager_exists() TO anon;

REVOKE ALL ON FUNCTION public.trigger_send_push(p_member_ids uuid[], p_organization_id uuid, p_title text, p_body text, p_type text, p_link text, p_data jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.trigger_send_push(p_member_ids uuid[], p_organization_id uuid, p_title text, p_body text, p_type text, p_link text, p_data jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.update_category_references() FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_category_references() TO service_role;

REVOKE ALL ON FUNCTION public.update_contract_product_usage() FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_contract_product_usage() TO service_role;

REVOKE ALL ON FUNCTION public.update_product_references() FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_product_references() TO service_role;

REVOKE ALL ON FUNCTION public.update_stock_after_movement() FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_stock_after_movement() TO service_role;

REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_updated_at_column() TO service_role;

REVOKE ALL ON FUNCTION public.user_has_org_access(org_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.user_has_org_access(org_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.user_has_org_access(org_id uuid) TO service_role;

REVOKE ALL ON FUNCTION public.validate_organization_slug() FROM PUBLIC;
GRANT ALL ON FUNCTION public.validate_organization_slug() TO service_role;

REVOKE ALL ON FUNCTION public.validate_purchase_campaign_dates() FROM PUBLIC;
GRANT ALL ON FUNCTION public.validate_purchase_campaign_dates() TO service_role;

GRANT ALL ON TABLE public.accounts_payable TO authenticated;
GRANT ALL ON TABLE public.accounts_payable TO service_role;

GRANT ALL ON TABLE public.accounts_receivable TO authenticated;
GRANT ALL ON TABLE public.accounts_receivable TO service_role;

GRANT ALL ON TABLE public.api_usage_log TO authenticated;
GRANT ALL ON TABLE public.api_usage_log TO service_role;

GRANT ALL ON TABLE public.bank_accounts TO authenticated;
GRANT ALL ON TABLE public.bank_accounts TO service_role;

GRANT ALL ON TABLE public.bank_reconciliation TO authenticated;
GRANT ALL ON TABLE public.bank_reconciliation TO service_role;

GRANT ALL ON TABLE public.campanhas_disparo TO authenticated;
GRANT ALL ON TABLE public.campanhas_disparo TO service_role;

GRANT ALL ON TABLE public.cash_inflows TO authenticated;
GRANT ALL ON TABLE public.cash_inflows TO service_role;

GRANT ALL ON TABLE public.cash_outflows TO authenticated;
GRANT ALL ON TABLE public.cash_outflows TO service_role;

GRANT ALL ON TABLE public.cashflow_attachments TO authenticated;
GRANT ALL ON TABLE public.cashflow_attachments TO service_role;

GRANT ALL ON TABLE public.catalogo_config TO authenticated;
GRANT ALL ON TABLE public.catalogo_config TO service_role;
GRANT SELECT ON TABLE public.catalogo_config TO anon;

GRANT ALL ON TABLE public.chatbot_agents TO authenticated;
GRANT ALL ON TABLE public.chatbot_agents TO service_role;

GRANT ALL ON TABLE public.client_delivery_request_items TO authenticated;
GRANT ALL ON TABLE public.client_delivery_request_items TO service_role;

GRANT ALL ON TABLE public.client_delivery_requests TO authenticated;
GRANT ALL ON TABLE public.client_delivery_requests TO service_role;

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE ON TABLE public.client_menu_items TO authenticated;
GRANT ALL ON TABLE public.client_menu_items TO service_role;

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE ON TABLE public.client_menus TO authenticated;
GRANT ALL ON TABLE public.client_menus TO service_role;

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE ON TABLE public.client_notifications TO authenticated;
GRANT ALL ON TABLE public.client_notifications TO service_role;

GRANT UPDATE(read_at) ON TABLE public.client_notifications TO authenticated;

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE ON TABLE public.client_push_tokens TO authenticated;
GRANT ALL ON TABLE public.client_push_tokens TO service_role;

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE ON TABLE public.client_stock_movements TO authenticated;
GRANT ALL ON TABLE public.client_stock_movements TO service_role;

GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE ON TABLE public.client_stock_settings TO authenticated;
GRANT ALL ON TABLE public.client_stock_settings TO service_role;

GRANT ALL ON TABLE public.communities TO authenticated;
GRANT ALL ON TABLE public.communities TO service_role;

GRANT ALL ON TABLE public.contract_product_members TO authenticated;
GRANT ALL ON TABLE public.contract_product_members TO service_role;

GRANT ALL ON TABLE public.contract_products TO authenticated;
GRANT ALL ON TABLE public.contract_products TO service_role;

GRANT ALL ON TABLE public.contracts TO authenticated;
GRANT ALL ON TABLE public.contracts TO service_role;

GRANT ALL ON TABLE public.conversas_whatsapp TO authenticated;
GRANT ALL ON TABLE public.conversas_whatsapp TO service_role;

GRANT ALL ON TABLE public.cooperative_documents TO authenticated;
GRANT ALL ON TABLE public.cooperative_documents TO service_role;

GRANT ALL ON TABLE public.cooperative_participation TO authenticated;
GRANT ALL ON TABLE public.cooperative_participation TO service_role;

GRANT ALL ON TABLE public.cooperative_quota_payments TO authenticated;
GRANT ALL ON TABLE public.cooperative_quota_payments TO service_role;

GRANT ALL ON TABLE public.crm_leads TO authenticated;
GRANT ALL ON TABLE public.crm_leads TO service_role;

GRANT ALL ON TABLE public.crops TO authenticated;
GRANT ALL ON TABLE public.crops TO service_role;

GRANT ALL ON TABLE public.delivery_points TO authenticated;
GRANT ALL ON TABLE public.delivery_points TO service_role;

GRANT ALL ON TABLE public.delivery_route_items TO authenticated;
GRANT ALL ON TABLE public.delivery_route_items TO service_role;

GRANT ALL ON TABLE public.delivery_routes TO authenticated;
GRANT ALL ON TABLE public.delivery_routes TO service_role;

GRANT ALL ON TABLE public.delivery_routes_out TO authenticated;
GRANT ALL ON TABLE public.delivery_routes_out TO service_role;

GRANT ALL ON TABLE public.disparo_mensagens TO authenticated;
GRANT ALL ON TABLE public.disparo_mensagens TO service_role;

GRANT ALL ON TABLE public.distribution_centers TO authenticated;
GRANT ALL ON TABLE public.distribution_centers TO service_role;

GRANT ALL ON TABLE public.drivers TO authenticated;
GRANT ALL ON TABLE public.drivers TO service_role;

GRANT ALL ON TABLE public.expense_types TO authenticated;
GRANT ALL ON TABLE public.expense_types TO service_role;

GRANT ALL ON TABLE public.external_users TO authenticated;
GRANT ALL ON TABLE public.external_users TO service_role;

GRANT ALL ON TABLE public.government_entities TO authenticated;
GRANT ALL ON TABLE public.government_entities TO service_role;

GRANT ALL ON TABLE public.id_card_settings TO authenticated;
GRANT ALL ON TABLE public.id_card_settings TO service_role;

GRANT ALL ON TABLE public.land_information TO authenticated;
GRANT ALL ON TABLE public.land_information TO service_role;

GRANT ALL ON TABLE public.lead_interacoes TO authenticated;
GRANT ALL ON TABLE public.lead_interacoes TO service_role;

GRANT ALL ON TABLE public.lead_mensagens_enviadas TO authenticated;
GRANT ALL ON TABLE public.lead_mensagens_enviadas TO service_role;

GRANT ALL ON TABLE public.marketplace_contracts TO authenticated;
GRANT ALL ON TABLE public.marketplace_contracts TO service_role;

GRANT ALL ON TABLE public.marketplace_offers TO authenticated;
GRANT ALL ON TABLE public.marketplace_offers TO service_role;

GRANT ALL ON TABLE public.member_cashflow_entries TO authenticated;
GRANT ALL ON TABLE public.member_cashflow_entries TO service_role;

GRANT ALL ON TABLE public.member_dependents TO authenticated;
GRANT ALL ON TABLE public.member_dependents TO service_role;

GRANT ALL ON TABLE public.member_documents TO authenticated;
GRANT ALL ON TABLE public.member_documents TO service_role;

GRANT ALL ON TABLE public.member_notifications TO authenticated;
GRANT ALL ON TABLE public.member_notifications TO service_role;

GRANT ALL ON TABLE public.member_organizations TO authenticated;
GRANT ALL ON TABLE public.member_organizations TO service_role;

GRANT ALL ON TABLE public.member_payments TO authenticated;
GRANT ALL ON TABLE public.member_payments TO service_role;

GRANT ALL ON TABLE public.member_production TO authenticated;
GRANT ALL ON TABLE public.member_production TO service_role;

GRANT ALL ON TABLE public.member_production_plan TO authenticated;
GRANT ALL ON TABLE public.member_production_plan TO service_role;

GRANT ALL ON TABLE public.member_profile_updates TO authenticated;
GRANT ALL ON TABLE public.member_profile_updates TO service_role;

GRANT ALL ON TABLE public.member_push_tokens TO authenticated;
GRANT ALL ON TABLE public.member_push_tokens TO service_role;

GRANT ALL ON TABLE public.member_spouses TO authenticated;
GRANT ALL ON TABLE public.member_spouses TO service_role;

GRANT ALL ON TABLE public.members TO authenticated;
GRANT ALL ON TABLE public.members TO service_role;

GRANT ALL ON TABLE public.nfe_destinatarios TO authenticated;
GRANT ALL ON TABLE public.nfe_destinatarios TO service_role;

GRANT ALL ON TABLE public.nfe_document_items TO authenticated;
GRANT ALL ON TABLE public.nfe_document_items TO service_role;

GRANT ALL ON TABLE public.nfe_documents TO authenticated;
GRANT ALL ON TABLE public.nfe_documents TO service_role;

GRANT ALL ON TABLE public.nfe_webhook_logs TO authenticated;
GRANT ALL ON TABLE public.nfe_webhook_logs TO service_role;

GRANT ALL ON TABLE public.notification_campaigns TO authenticated;
GRANT ALL ON TABLE public.notification_campaigns TO service_role;

GRANT ALL ON TABLE public.organization_api_limits TO authenticated;
GRANT ALL ON TABLE public.organization_api_limits TO service_role;

GRANT ALL ON TABLE public.organization_nfe_configs TO authenticated;
GRANT ALL ON TABLE public.organization_nfe_configs TO service_role;

GRANT ALL ON TABLE public.organizations TO authenticated;
GRANT ALL ON TABLE public.organizations TO service_role;

GRANT SELECT(id) ON TABLE public.organizations TO anon;

GRANT SELECT(slug) ON TABLE public.organizations TO anon;

GRANT ALL ON TABLE public.paa_contracts TO authenticated;
GRANT ALL ON TABLE public.paa_contracts TO service_role;

GRANT ALL ON TABLE public.pedidos_catalogo TO authenticated;
GRANT ALL ON TABLE public.pedidos_catalogo TO service_role;
GRANT INSERT ON TABLE public.pedidos_catalogo TO anon;

GRANT ALL ON TABLE public.pedidos_whatsapp TO authenticated;
GRANT ALL ON TABLE public.pedidos_whatsapp TO service_role;

GRANT ALL ON TABLE public.pnae_configuracoes TO authenticated;
GRANT ALL ON TABLE public.pnae_configuracoes TO service_role;

GRANT ALL ON TABLE public.pnae_contratos TO authenticated;
GRANT ALL ON TABLE public.pnae_contratos TO service_role;

GRANT ALL ON TABLE public.pnae_cooperativa_prefeitura TO authenticated;
GRANT ALL ON TABLE public.pnae_cooperativa_prefeitura TO service_role;

GRANT ALL ON TABLE public.pnae_cooperativas TO authenticated;
GRANT ALL ON TABLE public.pnae_cooperativas TO service_role;

GRANT ALL ON TABLE public.pnae_documentos TO authenticated;
GRANT ALL ON TABLE public.pnae_documentos TO service_role;

GRANT ALL ON TABLE public.pnae_editais TO authenticated;
GRANT ALL ON TABLE public.pnae_editais TO service_role;

GRANT ALL ON TABLE public.pnae_edital_itens TO authenticated;
GRANT ALL ON TABLE public.pnae_edital_itens TO service_role;

GRANT ALL ON TABLE public.pnae_entrega_itens TO authenticated;
GRANT ALL ON TABLE public.pnae_entrega_itens TO service_role;

GRANT ALL ON TABLE public.pnae_entregas TO authenticated;
GRANT ALL ON TABLE public.pnae_entregas TO service_role;

GRANT ALL ON TABLE public.pnae_estoque_marketplace TO authenticated;
GRANT ALL ON TABLE public.pnae_estoque_marketplace TO service_role;

GRANT ALL ON TABLE public.pnae_homologacao_mensagens TO authenticated;
GRANT ALL ON TABLE public.pnae_homologacao_mensagens TO service_role;

GRANT ALL ON TABLE public.pnae_hub_alertas TO authenticated;
GRANT ALL ON TABLE public.pnae_hub_alertas TO service_role;

GRANT ALL ON TABLE public.pnae_lista_produtos TO authenticated;
GRANT ALL ON TABLE public.pnae_lista_produtos TO service_role;

GRANT ALL ON TABLE public.pnae_matriculas TO authenticated;
GRANT ALL ON TABLE public.pnae_matriculas TO service_role;

GRANT ALL ON TABLE public.pnae_ponto_usuarios TO authenticated;
GRANT ALL ON TABLE public.pnae_ponto_usuarios TO service_role;

GRANT ALL ON TABLE public.pnae_pontos_entrega TO authenticated;
GRANT ALL ON TABLE public.pnae_pontos_entrega TO service_role;

GRANT ALL ON TABLE public.pnae_prefeituras TO authenticated;
GRANT ALL ON TABLE public.pnae_prefeituras TO service_role;

GRANT ALL ON TABLE public.pnae_proposta_documentos TO authenticated;
GRANT ALL ON TABLE public.pnae_proposta_documentos TO service_role;

GRANT ALL ON TABLE public.pnae_proposta_itens TO authenticated;
GRANT ALL ON TABLE public.pnae_proposta_itens TO service_role;

GRANT ALL ON TABLE public.pnae_propostas TO authenticated;
GRANT ALL ON TABLE public.pnae_propostas TO service_role;

GRANT ALL ON TABLE public.pnae_termos_compromisso TO authenticated;
GRANT ALL ON TABLE public.pnae_termos_compromisso TO service_role;

GRANT ALL ON TABLE public.pnae_tomada_preco_itens TO authenticated;
GRANT ALL ON TABLE public.pnae_tomada_preco_itens TO service_role;

GRANT ALL ON TABLE public.pnae_tomada_preco_respostas TO authenticated;
GRANT ALL ON TABLE public.pnae_tomada_preco_respostas TO service_role;

GRANT ALL ON TABLE public.pnae_tomada_precos TO authenticated;
GRANT ALL ON TABLE public.pnae_tomada_precos TO service_role;

GRANT ALL ON TABLE public.pnae_usuarios TO authenticated;
GRANT ALL ON TABLE public.pnae_usuarios TO service_role;

GRANT ALL ON TABLE public.producer_limits TO authenticated;
GRANT ALL ON TABLE public.producer_limits TO service_role;

GRANT ALL ON TABLE public.producer_program_limits TO authenticated;
GRANT ALL ON TABLE public.producer_program_limits TO service_role;

GRANT ALL ON TABLE public.production_contract_links TO authenticated;
GRANT ALL ON TABLE public.production_contract_links TO service_role;

GRANT ALL ON TABLE public.production_delivery TO authenticated;
GRANT ALL ON TABLE public.production_delivery TO service_role;

GRANT ALL ON TABLE public.production_payments TO authenticated;
GRANT ALL ON TABLE public.production_payments TO service_role;

GRANT ALL ON TABLE public.products TO authenticated;
GRANT ALL ON TABLE public.products TO service_role;

GRANT SELECT(id) ON TABLE public.products TO anon;

GRANT SELECT(name) ON TABLE public.products TO anon;

GRANT SELECT(category) ON TABLE public.products TO anon;

GRANT SELECT(unit) ON TABLE public.products TO anon;

GRANT SELECT(is_active) ON TABLE public.products TO anon;

GRANT SELECT(image_url) ON TABLE public.products TO anon;

GRANT SELECT(descricao_catalogo) ON TABLE public.products TO anon;

GRANT SELECT(disponivel_catalogo) ON TABLE public.products TO anon;

GRANT SELECT(estoque_venda) ON TABLE public.products TO anon;

GRANT SELECT(organization_id) ON TABLE public.products TO anon;

GRANT SELECT(price_per_unit) ON TABLE public.products TO anon;

GRANT ALL ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;

GRANT ALL ON TABLE public.projects TO authenticated;
GRANT ALL ON TABLE public.projects TO service_role;

GRANT ALL ON TABLE public.prospeccao_campanhas TO authenticated;
GRANT ALL ON TABLE public.prospeccao_campanhas TO service_role;

GRANT ALL ON TABLE public.prospeccao_credits TO authenticated;
GRANT ALL ON TABLE public.prospeccao_credits TO service_role;

GRANT ALL ON TABLE public.purchase_campaign_adhesions TO authenticated;
GRANT ALL ON TABLE public.purchase_campaign_adhesions TO service_role;

GRANT ALL ON TABLE public.purchase_campaign_quotes TO authenticated;
GRANT ALL ON TABLE public.purchase_campaign_quotes TO service_role;

GRANT ALL ON TABLE public.purchase_campaigns TO authenticated;
GRANT ALL ON TABLE public.purchase_campaigns TO service_role;

GRANT ALL ON TABLE public.radar_chamada_versoes TO authenticated;
GRANT ALL ON TABLE public.radar_chamada_versoes TO service_role;

GRANT ALL ON TABLE public.radar_chamadas TO authenticated;
GRANT ALL ON TABLE public.radar_chamadas TO service_role;

GRANT ALL ON TABLE public.radar_cron_token TO service_role;

GRANT ALL ON TABLE public.radar_execucoes TO authenticated;
GRANT ALL ON TABLE public.radar_execucoes TO service_role;

GRANT ALL ON TABLE public.radar_fontes TO authenticated;
GRANT ALL ON TABLE public.radar_fontes TO service_role;

GRANT ALL ON TABLE public.radar_municipios TO authenticated;
GRANT ALL ON TABLE public.radar_municipios TO service_role;

GRANT ALL ON TABLE public.radar_perfil TO authenticated;
GRANT ALL ON TABLE public.radar_perfil TO service_role;

GRANT ALL ON TABLE public.radar_produtos TO authenticated;
GRANT ALL ON TABLE public.radar_produtos TO service_role;

GRANT ALL ON TABLE public.recurring_transactions TO authenticated;
GRANT ALL ON TABLE public.recurring_transactions TO service_role;

GRANT ALL ON TABLE public.revenue_types TO authenticated;
GRANT ALL ON TABLE public.revenue_types TO service_role;

GRANT ALL ON TABLE public.route_productions TO authenticated;
GRANT ALL ON TABLE public.route_productions TO service_role;

GRANT ALL ON TABLE public.shopping_cart TO authenticated;
GRANT ALL ON TABLE public.shopping_cart TO service_role;

GRANT ALL ON TABLE public.stock_items TO authenticated;
GRANT ALL ON TABLE public.stock_items TO service_role;

GRANT ALL ON TABLE public.stock_movements TO authenticated;
GRANT ALL ON TABLE public.stock_movements TO service_role;

GRANT ALL ON TABLE public.store_products TO authenticated;
GRANT ALL ON TABLE public.store_products TO service_role;

GRANT ALL ON TABLE public.stores TO authenticated;
GRANT ALL ON TABLE public.stores TO service_role;

GRANT ALL ON TABLE public.tabela_frete TO authenticated;
GRANT ALL ON TABLE public.tabela_frete TO service_role;
GRANT SELECT ON TABLE public.tabela_frete TO anon;

GRANT ALL ON TABLE public.textos_prospeccao TO authenticated;
GRANT ALL ON TABLE public.textos_prospeccao TO service_role;

GRANT ALL ON TABLE public.training_videos TO authenticated;
GRANT ALL ON TABLE public.training_videos TO service_role;

GRANT ALL ON TABLE public.user_organizations TO authenticated;
GRANT ALL ON TABLE public.user_organizations TO service_role;

GRANT ALL ON TABLE public.user_permissions TO authenticated;
GRANT ALL ON TABLE public.user_permissions TO service_role;

GRANT ALL ON TABLE public.user_roles TO authenticated;
GRANT ALL ON TABLE public.user_roles TO service_role;

GRANT ALL ON TABLE public.vehicles TO authenticated;
GRANT ALL ON TABLE public.vehicles TO service_role;

GRANT ALL ON TABLE public.whatsapp_instances TO authenticated;
GRANT ALL ON TABLE public.whatsapp_instances TO service_role;

GRANT ALL ON TABLE public.whatsapp_messages TO authenticated;
GRANT ALL ON TABLE public.whatsapp_messages TO service_role;


-- Novo usuário ganha um perfil
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Arquivos
INSERT INTO storage.buckets (id, name, public) VALUES ('cashflow-attachments', 'cashflow-attachments', false) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
INSERT INTO storage.buckets (id, name, public) VALUES ('contracts', 'contracts', false) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
INSERT INTO storage.buckets (id, name, public) VALUES ('cooperative-documents', 'cooperative-documents', false) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
INSERT INTO storage.buckets (id, name, public) VALUES ('cooperative-participation', 'cooperative-participation', true) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
INSERT INTO storage.buckets (id, name, public) VALUES ('member-documents', 'member-documents', false) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
INSERT INTO storage.buckets (id, name, public) VALUES ('member-photos', 'member-photos', true) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
INSERT INTO storage.buckets (id, name, public) VALUES ('payment-proofs', 'payment-proofs', false) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
INSERT INTO storage.buckets (id, name, public) VALUES ('pnae-documents', 'pnae-documents', false) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
INSERT INTO storage.buckets (id, name, public) VALUES ('product-images', 'product-images', true) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
INSERT INTO storage.buckets (id, name, public) VALUES ('training-videos', 'training-videos', false) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
CREATE POLICY "Cooperativa altera seus arquivos" ON storage.objects FOR UPDATE TO authenticated USING ((can_access_file(bucket_id, name, owner_id) AND is_staff())) WITH CHECK ((can_access_file(bucket_id, name, owner_id) AND is_staff()));
CREATE POLICY "Cooperativa envia arquivos" ON storage.objects FOR INSERT TO authenticated WITH CHECK ((is_staff() AND (bucket_id = ANY (ARRAY['product-images'::text, 'member-photos'::text, 'cooperative-participation'::text, 'contracts'::text, 'payment-proofs'::text, 'member-documents'::text, 'cashflow-attachments'::text, 'pnae-documents'::text]))));
CREATE POLICY "Cooperativa exclui seus arquivos" ON storage.objects FOR DELETE TO authenticated USING ((can_access_file(bucket_id, name, owner_id) AND is_staff()));
CREATE POLICY "Cooperativa lê seus arquivos" ON storage.objects FOR SELECT TO authenticated USING (can_access_file(bucket_id, name, owner_id));
CREATE POLICY "Org admins can delete cooperative-documents files" ON storage.objects FOR DELETE TO authenticated USING (((bucket_id = 'cooperative-documents'::text) AND has_org_role(((storage.foldername(name))[1])::uuid, 'admin'::org_role)));
CREATE POLICY "Org managers can update cooperative-documents files" ON storage.objects FOR UPDATE TO authenticated USING (((bucket_id = 'cooperative-documents'::text) AND has_org_role(((storage.foldername(name))[1])::uuid, 'manager'::org_role)));
CREATE POLICY "Org managers can upload cooperative-documents files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (((bucket_id = 'cooperative-documents'::text) AND has_org_role(((storage.foldername(name))[1])::uuid, 'manager'::org_role)));
CREATE POLICY "Org members can read cooperative-documents files" ON storage.objects FOR SELECT TO authenticated USING (((bucket_id = 'cooperative-documents'::text) AND user_has_org_access(((storage.foldername(name))[1])::uuid)));
CREATE POLICY "training delete gestor" ON storage.objects FOR DELETE TO authenticated USING (((bucket_id = 'training-videos'::text) AND is_system_manager()));
CREATE POLICY "training insert gestor" ON storage.objects FOR INSERT TO authenticated WITH CHECK (((bucket_id = 'training-videos'::text) AND is_system_manager()));
CREATE POLICY "training read" ON storage.objects FOR SELECT TO authenticated USING ((bucket_id = 'training-videos'::text));
CREATE POLICY "training update gestor" ON storage.objects FOR UPDATE TO authenticated USING (((bucket_id = 'training-videos'::text) AND is_system_manager()));

-- Dados iniciais
INSERT INTO public.revenue_types (name, description) VALUES ('Cotas de Membros', 'Pagamento de cotas pelos membros da cooperativa');
INSERT INTO public.revenue_types (name, description) VALUES ('Doações', 'Doações recebidas de terceiros');
INSERT INTO public.revenue_types (name, description) VALUES ('Outros', 'Outras receitas não especificadas');
INSERT INTO public.revenue_types (name, description) VALUES ('Prestação de Serviços', 'Receitas de serviços prestados pela cooperativa');
INSERT INTO public.revenue_types (name, description) VALUES ('Subsídios Governamentais', 'Recursos recebidos do governo');
INSERT INTO public.revenue_types (name, description) VALUES ('Venda de Produtos', 'Receitas provenientes da venda de produtos agrícolas');
INSERT INTO public.expense_types (name, description) VALUES ('Combustível e Transporte', 'Gastos com combustível e transportes');
INSERT INTO public.expense_types (name, description) VALUES ('Compra de Insumos', 'Aquisição de sementes, fertilizantes, defensivos');
INSERT INTO public.expense_types (name, description) VALUES ('Energia Elétrica', 'Conta de luz das instalações');
INSERT INTO public.expense_types (name, description) VALUES ('Manutenção de Equipamentos', 'Reparos e manutenção de máquinas e equipamentos');
INSERT INTO public.expense_types (name, description) VALUES ('Material de Escritório', 'Papelaria e materiais administrativos');
INSERT INTO public.expense_types (name, description) VALUES ('Outros', 'Outras despesas não especificadas');
INSERT INTO public.expense_types (name, description) VALUES ('Pagamento de Funcionários', 'Salários e encargos trabalhistas');
INSERT INTO public.expense_types (name, description) VALUES ('Taxas e Impostos', 'Taxas governamentais e impostos');
INSERT INTO public.expense_types (name, description) VALUES ('Telefone e Internet', 'Despesas com comunicação');
INSERT INTO public.radar_cron_token (id) VALUES (1);
INSERT INTO private.app_config (id) VALUES (1);

-- Atualização em tempo real
ALTER PUBLICATION supabase_realtime ADD TABLE public.client_notifications;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
