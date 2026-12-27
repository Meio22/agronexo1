-- Etapa 7 (Documentos, alertas e avisos): rode depois de 06-cota-descontos.sql. Pode rodar mais de uma vez.

-- 1. Documentos da cooperativa ------------------------------------------------------------
-- O aviso antigo usava um campo que não existe (title) e impedia cadastrar qualquer documento.
-- Além disso, avisava todos os cooperados a cada certidão, que eles não veem no app.
DROP TRIGGER IF EXISTS trg_notify_cooperative_document_inserted ON public.cooperative_documents;
DROP FUNCTION IF EXISTS public.notify_cooperative_document_inserted();

ALTER TYPE public.cooperative_document_type ADD VALUE IF NOT EXISTS 'cnpj';
ALTER TYPE public.cooperative_document_type ADD VALUE IF NOT EXISTS 'caf_juridica';
ALTER TYPE public.cooperative_document_type ADD VALUE IF NOT EXISTS 'estatuto';
ALTER TYPE public.cooperative_document_type ADD VALUE IF NOT EXISTS 'regimento';
ALTER TYPE public.cooperative_document_type ADD VALUE IF NOT EXISTS 'ata_posse';
ALTER TYPE public.cooperative_document_type ADD VALUE IF NOT EXISTS 'ata_assembleia';
ALTER TYPE public.cooperative_document_type ADD VALUE IF NOT EXISTS 'declaracao_producao';
ALTER TYPE public.cooperative_document_type ADD VALUE IF NOT EXISTS 'declaracao_limite';

ALTER TABLE public.cooperative_documents ADD COLUMN IF NOT EXISTS version integer DEFAULT 1 NOT NULL;

CREATE TABLE IF NOT EXISTS public.cooperative_document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.cooperative_documents(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  version integer NOT NULL,
  document_number text, issuer text, issue_date date, expiry_date date, file_path text, file_name text, notes text,
  replaced_at timestamptz DEFAULT now() NOT NULL,
  replaced_by uuid,
  UNIQUE (document_id, version)
);
ALTER TABLE public.cooperative_document_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Cooperativa consulta" ON public.cooperative_document_versions;
CREATE POLICY "Cooperativa consulta" ON public.cooperative_document_versions FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));
REVOKE ALL ON public.cooperative_document_versions FROM anon, authenticated;
GRANT SELECT ON public.cooperative_document_versions TO authenticated;
GRANT ALL ON public.cooperative_document_versions TO service_role;

-- Guarda a versão atual no histórico e coloca a nova no lugar.
CREATE OR REPLACE FUNCTION public.renovar_documento(_id uuid, _numero text, _emissor text, _emissao date, _validade date, _arquivo text, _nome_arquivo text, _obs text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE d public.cooperative_documents;
BEGIN
  SELECT * INTO d FROM public.cooperative_documents WHERE id = _id FOR UPDATE;
  IF NOT FOUND OR NOT public.has_org_role(d.organization_id, 'manager') THEN RAISE EXCEPTION 'Documento não encontrado ou sem permissão para renovar.'; END IF;
  IF _validade < _emissao THEN RAISE EXCEPTION 'A validade vem antes da data de emissão.'; END IF;
  IF _arquivo IS NOT NULL AND (_arquivo NOT LIKE d.organization_id || '/' || d.id || '/%' OR _arquivo = d.file_path) THEN RAISE EXCEPTION 'Arquivo inválido.'; END IF;
  INSERT INTO public.cooperative_document_versions (document_id, organization_id, version, document_number, issuer, issue_date, expiry_date, file_path, file_name, notes, replaced_by)
  VALUES (d.id, d.organization_id, d.version, d.document_number, d.issuer, d.issue_date, d.expiry_date, d.file_path, d.file_name, d.notes, auth.uid());
  UPDATE public.cooperative_documents SET version = d.version + 1, document_number = nullif(btrim(_numero), ''), issuer = nullif(btrim(_emissor), ''),
    issue_date = _emissao, expiry_date = _validade, file_path = _arquivo, file_name = _nome_arquivo, notes = nullif(btrim(_obs), '') WHERE id = d.id;
  RETURN d.version + 1;
END $$;

-- 2. Lista de habilitação PNAE e PAA ------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.qualification_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  -- Itens da lista de referência têm chave; os que a cooperativa cria, não
  item_key text,
  name text NOT NULL CHECK (btrim(name) <> ''),
  notes text,
  -- Todos estes tipos precisam estar em dia. O item criado pela cooperativa aponta direto para um documento.
  document_types text[] DEFAULT '{}' NOT NULL,
  document_id uuid REFERENCES public.cooperative_documents(id) ON DELETE SET NULL,
  per_call boolean DEFAULT false NOT NULL,
  not_applicable boolean DEFAULT false NOT NULL,
  position integer DEFAULT 100 NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL,
  UNIQUE (organization_id, item_key)
);
ALTER TABLE public.qualification_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Cooperativa consulta" ON public.qualification_items;
CREATE POLICY "Cooperativa consulta" ON public.qualification_items FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));
DROP POLICY IF EXISTS "Gerente inclui" ON public.qualification_items;
CREATE POLICY "Gerente inclui" ON public.qualification_items FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, 'manager') AND item_key IS NULL);
DROP POLICY IF EXISTS "Gerente altera" ON public.qualification_items;
CREATE POLICY "Gerente altera" ON public.qualification_items FOR UPDATE TO authenticated USING (public.has_org_role(organization_id, 'manager')) WITH CHECK (public.has_org_role(organization_id, 'manager'));
DROP POLICY IF EXISTS "Gerente remove o que criou" ON public.qualification_items;
CREATE POLICY "Gerente remove o que criou" ON public.qualification_items FOR DELETE TO authenticated USING (public.has_org_role(organization_id, 'manager') AND item_key IS NULL);
REVOKE ALL ON public.qualification_items FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.qualification_items TO authenticated;
GRANT UPDATE (document_id, not_applicable) ON public.qualification_items TO authenticated;
GRANT ALL ON public.qualification_items TO service_role;

CREATE OR REPLACE FUNCTION public.criar_lista_habilitacao(_org uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
  INSERT INTO public.qualification_items (organization_id, item_key, name, notes, document_types, per_call, position)
  SELECT _org, * FROM (VALUES
    ('cnpj', 'Comprovante de inscrição no CNPJ', NULL, ARRAY['cnpj'], false, 1),
    ('caf', 'CAF jurídica da cooperativa', NULL, ARRAY['caf_juridica'], false, 2),
    ('federal', 'Certidão negativa de débitos federais', 'Receita Federal e Dívida Ativa da União; inclui o INSS', ARRAY['certidao_federal'], false, 3),
    ('fgts', 'Certificado de regularidade do FGTS', NULL, ARRAY['certidao_fgts'], false, 4),
    ('estatuto', 'Estatuto social e ata de posse da diretoria atual', NULL, ARRAY['estatuto','ata_posse'], false, 5),
    ('producao', 'Declaração de produção própria dos cooperados', NULL, ARRAY['declaracao_producao'], false, 6),
    ('limite', 'Declaração de controle do limite individual de venda', 'Assinada pelo representante legal', ARRAY['declaracao_limite'], false, 7),
    ('sanitario', 'Documentos sanitários dos produtos processados', 'Quando a chamada pede polpa, mel ou outros processados', ARRAY['licenca_sanitaria'], false, 8),
    ('projeto', 'Projeto de venda', 'Feito para cada chamada pública', ARRAY[]::text[], true, 9)
  ) AS v
  ON CONFLICT (organization_id, item_key) DO NOTHING
$$;
CREATE OR REPLACE FUNCTION public.lista_habilitacao_nova_cooperativa() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN PERFORM public.criar_lista_habilitacao(NEW.id); RETURN NULL; END $$;
DROP TRIGGER IF EXISTS lista_habilitacao_nova_cooperativa ON public.organizations;
CREATE TRIGGER lista_habilitacao_nova_cooperativa AFTER INSERT ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.lista_habilitacao_nova_cooperativa();
SELECT public.criar_lista_habilitacao(id) FROM public.organizations;

-- O item não pode apontar para documento de outra cooperativa
CREATE OR REPLACE FUNCTION public.habilitacao_confere_documento() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NEW.document_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.cooperative_documents d WHERE d.id = NEW.document_id AND d.organization_id = NEW.organization_id) THEN
    RAISE EXCEPTION 'Documento não encontrado.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS habilitacao_confere_documento ON public.qualification_items;
CREATE TRIGGER habilitacao_confere_documento BEFORE INSERT OR UPDATE OF document_id ON public.qualification_items FOR EACH ROW EXECUTE FUNCTION public.habilitacao_confere_documento();

-- 3. Quem produz o quê e CAF a regularizar (mesmas regras da lista de Membros) ------------
CREATE OR REPLACE FUNCTION public.produtos_dos_cooperados(_org uuid) RETURNS TABLE (member_id uuid, produto text, nome text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS d), t AS (
    SELECT p.member_id, p.product_type FROM public.member_production_plan p, hoje WHERE p.organization_id = _org AND p.year = extract(year FROM hoje.d) AND p.estimated_quantity > 0
    UNION ALL
    SELECT l.member_id, l.product_type FROM public.member_production l, hoje WHERE l.organization_id = _org AND l.production_date >= hoje.d - interval '1 year' AND coalesce(l.status, '') !~* 'rejeit|cancel|reject')
  SELECT t.member_id, split_part(public.chave_produto(t.product_type, NULL), '|', 1), min(btrim(t.product_type)) FROM t WHERE btrim(coalesce(t.product_type, '')) <> '' GROUP BY 1, 2
$$;
CREATE OR REPLACE FUNCTION public.caf_a_regularizar(_numero text, _validade date) RETURNS boolean
LANGUAGE sql STABLE SET search_path TO '' AS $$
  SELECT public.caf_pendente(_numero, _validade) OR coalesce(_validade <= (now() AT TIME ZONE 'America/Sao_Paulo')::date + 60, false)
$$;
-- Quem tem entrega marcada no mês atual, em contrato ativo
CREATE OR REPLACE FUNCTION public.entregam_este_mes(_org uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT DISTINCT a.member_id FROM public.contract_product_member_months a
  JOIN public.contract_products p ON p.id = a.contract_product_id JOIN public.contracts c ON c.id = p.contract_id
  WHERE a.organization_id = _org AND c.is_active AND c.delivered_at IS NULL AND a.mes = date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date
$$;

-- 4. Alertas ------------------------------------------------------------------------------
-- Só os dados; o texto e o botão ficam em src/lib/alertas.ts.
CREATE OR REPLACE FUNCTION public.alertas_da_cooperativa(_org uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date; r jsonb;
BEGIN
  IF NOT public.user_has_org_access(_org) THEN RAISE EXCEPTION 'Sem acesso a esta cooperativa.'; END IF;
  SELECT jsonb_build_object(
    'documentos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', name, 'validade', expiry_date, 'dias', expiry_date - hoje) ORDER BY expiry_date, name), '[]')
      FROM public.cooperative_documents WHERE organization_id = _org AND expiry_date <= hoje + 45),
    'caf', (SELECT coalesce(jsonb_agg(m.name ORDER BY m.name), '[]') FROM public.members m WHERE m.organization_id = _org AND m.status = 'active' AND public.caf_a_regularizar(m.caf_dap_number, m.caf_valid_until)),
    'vendas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', name) ORDER BY created_at), '[]')
      FROM public.contracts WHERE organization_id = _org AND etapa = 'contrato' AND is_active AND delivered_at IS NULL AND encerrada_em IS NULL AND (end_date IS NULL OR end_date >= hoje)),
    'entregas', (SELECT count(*) FROM public.entregam_este_mes(_org) e JOIN public.members m ON m.id = e AND m.status = 'active'),
    'compras', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.name, 'status', c.status, 'dias', c.ends_at - hoje, 'fim', c.ends_at,
        'adesoes', (SELECT count(*) FROM public.purchase_campaign_adhesions a WHERE a.campaign_id = c.id),
        'orcamentos', (SELECT count(*) FROM public.purchase_campaign_quotes q WHERE q.campaign_id = c.id)) ORDER BY c.ends_at), '[]')
      FROM public.purchase_campaigns c WHERE c.organization_id = _org AND (c.status IN ('encerrada','cotando') OR (c.status = 'aberta' AND c.ends_at <= hoje + 14))),
    'radar', (SELECT coalesce(jsonb_agg(x ORDER BY x->>'prazo'), '[]') FROM (
      SELECT jsonb_build_object('id', id, 'orgao', orgao, 'numero', numero, 'prazo', (prazo_final AT TIME ZONE 'America/Sao_Paulo')::date, 'dias', (prazo_final AT TIME ZONE 'America/Sao_Paulo')::date - hoje) AS x
      FROM public.radar_chamadas r WHERE organization_id = _org AND confirmada AND status = 'aberto' AND prazo_final >= now() AND prazo_final < now() + interval '7 days'
        AND NOT EXISTS (SELECT 1 FROM public.contracts c WHERE c.radar_chamada_id = r.id) ORDER BY prazo_final LIMIT 20) t),
    'sem_producao', (SELECT count(*) FROM public.members m WHERE m.organization_id = _org AND m.status = 'active' AND m.id NOT IN (SELECT p.member_id FROM public.produtos_dos_cooperados(_org) p)),
    'cota', (SELECT jsonb_build_object('cooperados', count(DISTINCT cp.member_id), 'valor', coalesce(sum(q.amount - q.discounted_amount), 0))
      FROM public.cooperative_quota_payments q JOIN public.cooperative_participation cp ON cp.id = q.cooperative_participation_id JOIN public.members m ON m.id = cp.member_id
      WHERE m.organization_id = _org AND m.status = 'active' AND q.status <> 'paid' AND q.due_date < hoje)
  ) INTO r;
  RETURN r;
END $$;

-- 5. Avisos por grupo, leitura e WhatsApp --------------------------------------------------
ALTER TABLE public.notification_campaigns
  ADD COLUMN IF NOT EXISTS channels text[] DEFAULT '{app}' NOT NULL,
  ADD COLUMN IF NOT EXISTS audience_label text,
  ADD COLUMN IF NOT EXISTS recipients uuid[] DEFAULT '{}' NOT NULL;
ALTER TABLE public.notification_campaigns DROP CONSTRAINT IF EXISTS notification_campaigns_audience_check;
ALTER TABLE public.notification_campaigns ADD CONSTRAINT notification_campaigns_audience_check
  CHECK (audience IN ('all','community','members','product','sale','purchase','month','caf','no_production','no_app'));
CREATE INDEX IF NOT EXISTS idx_mn_campaign ON public.member_notifications ((data->>'campaign_id')) WHERE data ? 'campaign_id';

CREATE TABLE IF NOT EXISTS public.notification_whatsapp (
  campaign_id uuid NOT NULL REFERENCES public.notification_campaigns(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  phone text NOT NULL,
  -- 'enviando' que não termina fica assim: não dá para saber se chegou, e reenviar poderia repetir a mensagem
  status text DEFAULT 'pendente' NOT NULL CHECK (status IN ('pendente','enviando','enviado','erro')),
  error text,
  sent_at timestamptz,
  PRIMARY KEY (campaign_id, member_id)
);
ALTER TABLE public.notification_whatsapp ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Cooperativa consulta" ON public.notification_whatsapp;
CREATE POLICY "Cooperativa consulta" ON public.notification_whatsapp FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));
REVOKE ALL ON public.notification_whatsapp FROM anon, authenticated;
GRANT SELECT ON public.notification_whatsapp TO authenticated;
GRANT ALL ON public.notification_whatsapp TO service_role;
-- O histórico de avisos só é gravado pela função notifications-admin
REVOKE INSERT, UPDATE ON public.notification_campaigns FROM anon, authenticated;

-- Pega os próximos da fila sem que duas telas abertas mandem a mesma mensagem
CREATE OR REPLACE FUNCTION public.aviso_whatsapp_proximos(_campaign uuid, _n integer) RETURNS TABLE (member_id uuid, phone text)
LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
  UPDATE public.notification_whatsapp w SET status = 'enviando'
  WHERE w.campaign_id = _campaign AND w.member_id IN (SELECT x.member_id FROM public.notification_whatsapp x WHERE x.campaign_id = _campaign AND x.status = 'pendente' ORDER BY x.member_id LIMIT _n FOR UPDATE SKIP LOCKED)
  RETURNING w.member_id, w.phone
$$;

CREATE OR REPLACE FUNCTION public.telefone_whatsapp(_whatsapp text, _telefone text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT CASE WHEN length(n) IN (10, 11) THEN '55' || n WHEN length(n) IN (12, 13) AND n LIKE '55%' THEN n END
  FROM (SELECT x AS n, ord FROM unnest(ARRAY[_whatsapp, _telefone]) WITH ORDINALITY AS a(v, ord), LATERAL (SELECT regexp_replace(coalesce(v, ''), '^0+|\D', '', 'g') AS x) b) t
  WHERE length(n) BETWEEN 10 AND 13 ORDER BY ord LIMIT 1
$$;

-- Cooperados ativos do grupo: [{id, nome, app, whatsapp}]
CREATE OR REPLACE FUNCTION public.aviso_destinatarios(_org uuid, _tipo text, _valor text DEFAULT NULL, _ids uuid[] DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r jsonb;
BEGIN
  IF NOT public.user_has_org_access(_org) THEN RAISE EXCEPTION 'Sem acesso a esta cooperativa.'; END IF;
  IF _tipo IN ('community','product','sale','purchase') AND coalesce(_valor, '') = '' THEN RETURN '[]'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nome', m.name, 'app', m.app_password_set_at IS NOT NULL, 'whatsapp', public.telefone_whatsapp(m.whatsapp, m.phone)) ORDER BY m.name, m.id), '[]') INTO r
  FROM public.members m
  WHERE m.organization_id = _org AND m.status = 'active' AND CASE _tipo
    WHEN 'all' THEN true
    WHEN 'members' THEN m.id = ANY(coalesce(_ids, '{}'))
    WHEN 'community' THEN m.community_id::text = _valor
    WHEN 'product' THEN m.id IN (SELECT p.member_id FROM public.produtos_dos_cooperados(_org) p WHERE p.produto = split_part(public.chave_produto(_valor, NULL), '|', 1))
    WHEN 'sale' THEN m.id IN (SELECT x.member_id FROM public.contract_product_members x JOIN public.contract_products p ON p.id = x.contract_product_id JOIN public.contracts c ON c.id = p.contract_id WHERE c.id::text = _valor AND c.organization_id = _org)
    WHEN 'purchase' THEN m.id IN (SELECT a.member_id FROM public.purchase_campaign_adhesions a WHERE a.campaign_id::text = _valor AND a.organization_id = _org)
    WHEN 'month' THEN m.id IN (SELECT public.entregam_este_mes(_org))
    WHEN 'caf' THEN public.caf_a_regularizar(m.caf_dap_number, m.caf_valid_until)
    WHEN 'no_production' THEN m.id NOT IN (SELECT p.member_id FROM public.produtos_dos_cooperados(_org) p)
    WHEN 'no_app' THEN m.app_password_set_at IS NULL
    ELSE false END;
  RETURN r;
END $$;

-- Opções do campo "Qual": comunidades, produtos, vendas e compras
CREATE OR REPLACE FUNCTION public.aviso_opcoes(_org uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.user_has_org_access(_org) THEN RAISE EXCEPTION 'Sem acesso a esta cooperativa.'; END IF;
  RETURN jsonb_build_object(
    'community', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', name) ORDER BY name), '[]') FROM public.communities WHERE organization_id = _org),
    'product', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', produto, 'nome', nome) ORDER BY nome), '[]') FROM (SELECT produto, min(nome) AS nome FROM public.produtos_dos_cooperados(_org) GROUP BY 1) p),
    'sale', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.name) ORDER BY c.is_active DESC, c.created_at DESC), '[]') FROM public.contracts c WHERE c.organization_id = _org
      AND EXISTS (SELECT 1 FROM public.contract_products p JOIN public.contract_product_members x ON x.contract_product_id = p.id WHERE p.contract_id = c.id)),
    'purchase', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.name) ORDER BY c.created_at DESC), '[]') FROM public.purchase_campaigns c WHERE c.organization_id = _org AND c.status NOT IN ('rascunho','cancelada')));
END $$;

-- Últimos 100 avisos, com quantos leram no app e a situação do WhatsApp
CREATE OR REPLACE FUNCTION public.avisos_enviados(_org uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.user_has_org_access(_org) THEN RAISE EXCEPTION 'Sem acesso a esta cooperativa.'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'titulo', c.title, 'texto', c.body, 'grupo', c.audience_label, 'tipo', c.audience, 'canais', c.channels, 'total', c.sent_count, 'criado', c.created_at,
      'app', n.total, 'lidos', n.lidos, 'wa', w.total, 'wa_enviados', w.enviados, 'wa_pendentes', w.pendentes, 'wa_erros', w.erros) ORDER BY c.created_at DESC), '[]')
    FROM (SELECT * FROM public.notification_campaigns WHERE organization_id = _org ORDER BY created_at DESC LIMIT 100) c
    CROSS JOIN LATERAL (SELECT count(*) AS total, count(read_at) AS lidos FROM public.member_notifications n WHERE n.data ? 'campaign_id' AND n.data->>'campaign_id' = c.id::text AND n.organization_id = _org) n
    CROSS JOIN LATERAL (SELECT count(*) AS total, count(*) FILTER (WHERE status = 'enviado') AS enviados, count(*) FILTER (WHERE status = 'pendente') AS pendentes, count(*) FILTER (WHERE status IN ('erro','enviando')) AS erros FROM public.notification_whatsapp w WHERE w.campaign_id = c.id) w);
END $$;

-- Cada pessoa de um aviso: se recebeu no app, quando leu e a situação do WhatsApp
CREATE OR REPLACE FUNCTION public.aviso_pessoas(_campaign uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.notification_campaigns;
BEGIN
  SELECT * INTO c FROM public.notification_campaigns WHERE id = _campaign;
  IF NOT FOUND OR NOT public.user_has_org_access(c.organization_id) THEN RAISE EXCEPTION 'Aviso não encontrado.'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nome', m.name, 'whatsapp', public.telefone_whatsapp(m.whatsapp, m.phone), 'app', n.id IS NOT NULL, 'lido', n.read_at, 'wa', w.status, 'erro', w.error) ORDER BY m.name, m.id), '[]')
    FROM public.members m
    LEFT JOIN LATERAL (SELECT x.id, x.read_at FROM public.member_notifications x WHERE x.member_id = m.id AND x.data ? 'campaign_id' AND x.data->>'campaign_id' = _campaign::text LIMIT 1) n ON true
    LEFT JOIN public.notification_whatsapp w ON w.campaign_id = _campaign AND w.member_id = m.id
    WHERE m.organization_id = c.organization_id AND (m.id = ANY(c.recipients) OR n.id IS NOT NULL));
END $$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['renovar_documento(uuid,text,text,date,date,text,text,text)','alertas_da_cooperativa(uuid)','aviso_destinatarios(uuid,text,text,uuid[])','aviso_opcoes(uuid)','avisos_enviados(uuid)','aviso_pessoas(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION public.%1$s TO authenticated, service_role', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['criar_lista_habilitacao(uuid)','lista_habilitacao_nova_cooperativa()','habilitacao_confere_documento()','produtos_dos_cooperados(uuid)','caf_a_regularizar(text,date)','entregam_este_mes(uuid)','aviso_whatsapp_proximos(uuid,integer)','telefone_whatsapp(text,text)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated; GRANT EXECUTE ON FUNCTION public.%1$s TO service_role', f);
  END LOOP;
END $$;
NOTIFY pgrst, 'reload schema';
