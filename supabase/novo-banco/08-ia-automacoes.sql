-- Etapa 8: automações, funções do app e oportunidades com IA. Pode ser rodado de novo sem perder dados.

-- 1. Funções do app do cooperado (chave = false esconde) e última busca de oportunidades --------
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS app_features jsonb DEFAULT '{}' NOT NULL;

CREATE TABLE IF NOT EXISTS public.ai_opportunities (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  months integer NOT NULL,
  region text,
  items jsonb NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);
ALTER TABLE public.ai_opportunities ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Cooperativa consulta" ON public.ai_opportunities;
CREATE POLICY "Cooperativa consulta" ON public.ai_opportunities FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));
REVOKE ALL ON public.ai_opportunities FROM anon, authenticated;
GRANT SELECT ON public.ai_opportunities TO authenticated;
GRANT ALL ON public.ai_opportunities TO service_role;

-- 2. Automações ---------------------------------------------------------------------------------
-- Sem linha = desligada. Textos e regras ficam em automacao_conteudo; nomes e horários na tela, em src/lib/automacoes.ts.
CREATE TABLE IF NOT EXISTS public.automations (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  key text NOT NULL CHECK (key IN ('producao','vespera','caf','compra','radar','documentos','resumo')),
  enabled boolean DEFAULT false NOT NULL,
  enabled_at timestamptz,
  emails text[] DEFAULT '{}' NOT NULL,
  min_fit integer DEFAULT 70 NOT NULL CHECK (min_fit BETWEEN 0 AND 100),
  PRIMARY KEY (organization_id, key)
);
CREATE TABLE IF NOT EXISTS public.automation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  key text NOT NULL,
  -- Um horário só roda uma vez: a data, ou 'manual:<id>' quando alguém clica em Enviar agora
  slot text NOT NULL,
  status text DEFAULT 'executando' NOT NULL CHECK (status IN ('executando','ok','erro')),
  audience_label text,
  people integer DEFAULT 0 NOT NULL,
  message text,
  error text,
  -- Documentos, chamadas ou compras já avisados, para não repetir
  refs uuid[] DEFAULT '{}' NOT NULL,
  campaign_id uuid REFERENCES public.notification_campaigns(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now() NOT NULL,
  UNIQUE (organization_id, key, slot)
);
CREATE INDEX IF NOT EXISTS idx_automation_runs_org ON public.automation_runs (organization_id, created_at DESC);
ALTER TABLE public.notification_campaigns ADD COLUMN IF NOT EXISTS automation_key text;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['automations','automation_runs'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "Cooperativa consulta" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Cooperativa consulta" ON public.%I FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id))', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- Mesma lista de aviso_destinatarios, sem conferir o usuário: usada pelas automações
CREATE OR REPLACE FUNCTION public.aviso_grupo(_org uuid, _tipo text, _valor text DEFAULT NULL, _ids uuid[] DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r jsonb;
BEGIN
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
CREATE OR REPLACE FUNCTION public.aviso_destinatarios(_org uuid, _tipo text, _valor text DEFAULT NULL, _ids uuid[] DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.user_has_org_access(_org) THEN RAISE EXCEPTION 'Sem acesso a esta cooperativa.'; END IF;
  RETURN public.aviso_grupo(_org, _tipo, _valor, _ids);
END $$;

-- Horário de hoje, ou nulo quando hoje não é dia desta automação
CREATE OR REPLACE FUNCTION public.automacao_horario(_key text, _hoje date) RETURNS timestamptz
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT (_hoje + h) AT TIME ZONE 'America/Sao_Paulo' FROM (SELECT CASE _key
    WHEN 'producao' THEN CASE WHEN extract(day FROM _hoje) = 28 THEN time '08:00' END
    WHEN 'caf' THEN CASE WHEN extract(day FROM _hoje) = 1 THEN time '09:00' END
    WHEN 'resumo' THEN CASE WHEN extract(isodow FROM _hoje) = 1 THEN time '07:00' END
    WHEN 'vespera' THEN time '17:00' WHEN 'documentos' THEN time '07:00' ELSE time '08:00' END AS h) x
$$;

-- O que a automação mandaria agora, ou nulo quando não há o que avisar.
-- _previa: mostra a mensagem mesmo que o assunto já tenha sido avisado.
CREATE OR REPLACE FUNCTION public.automacao_conteudo(_org uuid, _key text, _agora timestamptz, _previa boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  hoje date := (_agora AT TIME ZONE 'America/Sao_Paulo')::date;
  feitos uuid[]; achados uuid[]; txt text; ids uuid[]; minimo integer;
BEGIN
  SELECT CASE WHEN _previa THEN '{}' ELSE coalesce(array_agg(x), '{}') END INTO feitos
  FROM public.automation_runs r, unnest(r.refs) x WHERE r.organization_id = _org AND r.key = _key AND r.status <> 'erro';

  IF _key = 'producao' THEN
    RETURN jsonb_build_object('titulo', 'Informe sua previsão de produção', 'tipo', 'no_production', 'rotulo', 'Sem produção cadastrada', 'link', '/app/planejamento',
      'texto', 'Olá! Ainda não recebemos sua previsão de produção para os próximos meses. Informe pelo app ou com a equipe técnica até o fim do mês.');
  ELSIF _key = 'caf' THEN
    RETURN jsonb_build_object('titulo', 'Renove sua CAF', 'tipo', 'caf', 'rotulo', 'CAF a renovar ou pendente', 'link', '/app/cadastro',
      'texto', 'Sua CAF vence em breve ou está pendente. Sem ela, não conseguimos incluir sua produção nas vendas ao PNAE e ao PAA. Procure a equipe para agendar.');
  ELSIF _key = 'vespera' THEN
    SELECT array_agg(DISTINCT p.member_id) INTO ids FROM public.delivery_routes d JOIN public.route_productions rp ON rp.route_id = d.id JOIN public.member_production p ON p.id = rp.production_id
    WHERE d.organization_id = _org AND d.route_date = hoje + 1 AND d.status NOT IN ('cancelled','completed');
    IF ids IS NULL AND NOT _previa THEN RETURN NULL; END IF;
    RETURN jsonb_build_object('titulo', 'Amanhã tem coleta', 'tipo', 'members', 'ids', coalesce(to_jsonb(ids), '[]'), 'rotulo', 'Com coleta marcada para amanhã', 'link', '/app/producoes',
      'texto', 'Amanhã, ' || to_char(hoje + 1, 'DD/MM') || ', tem coleta. Confira o que você vai entregar e deixe o produto separado e pesado. Qualquer dúvida, fale com a equipe.');
  ELSIF _key = 'compra' THEN
    SELECT array_agg(id), string_agg(name || ' (até ' || to_char(ends_at, 'DD/MM') || ')', ', ' ORDER BY ends_at, name) INTO achados, txt
    FROM public.purchase_campaigns WHERE organization_id = _org AND status = 'aberta' AND ends_at BETWEEN hoje AND hoje + 3 AND NOT id = ANY(feitos);
    IF achados IS NULL THEN RETURN NULL; END IF;
    RETURN jsonb_build_object('titulo', 'Últimos dias da compra coletiva', 'tipo', 'all', 'rotulo', 'Todos os cooperados', 'link', '/app/compras', 'refs', to_jsonb(achados),
      'texto', 'O prazo para entrar na compra coletiva está acabando: ' || txt || '. Se quiser participar, informe a quantidade pelo app ou com a equipe.');
  ELSIF _key = 'radar' THEN
    SELECT coalesce((SELECT min_fit FROM public.automations WHERE organization_id = _org AND key = 'radar'), 70) INTO minimo;
    SELECT array_agg(id), string_agg('- ' || coalesce(orgao, municipio, 'Órgão não informado') || coalesce(', ' || numero, '') || ': encaixe de ' || aderencia || '%, prazo ' || to_char(prazo_final AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY'), E'\n' ORDER BY prazo_final) INTO achados, txt
    FROM (SELECT * FROM public.radar_chamadas WHERE organization_id = _org AND confirmada AND status = 'aberto' AND prazo_final >= _agora AND aderencia >= minimo AND NOT id = ANY(feitos)
        AND NOT EXISTS (SELECT 1 FROM public.contracts c WHERE c.radar_chamada_id = radar_chamadas.id) ORDER BY prazo_final LIMIT 30) r;
    IF achados IS NULL THEN RETURN NULL; END IF;
    RETURN jsonb_build_object('titulo', 'Chamadas do PNAE que combinam com a cooperativa', 'refs', to_jsonb(achados), 'texto', E'O Radar encontrou chamadas abertas:\n' || txt || E'\n\nConfira prazos e exigências no edital.');
  ELSIF _key = 'documentos' THEN
    -- Avisa ao faltar 30, 15, 7 e 1 dia e no vencimento, em vez de repetir todo dia
    SELECT string_agg('- ' || name || CASE WHEN expiry_date < hoje THEN ': venceu em ' WHEN expiry_date = hoje THEN ': vence hoje, ' ELSE ': vence em ' END || to_char(expiry_date, 'DD/MM/YYYY'), E'\n' ORDER BY expiry_date, name) INTO txt
    FROM public.cooperative_documents WHERE organization_id = _org AND CASE WHEN _previa THEN expiry_date <= hoje + 30 ELSE expiry_date - hoje IN (30, 15, 7, 1, 0) END;
    IF txt IS NULL THEN RETURN NULL; END IF;
    RETURN jsonb_build_object('titulo', 'Documentos da cooperativa perto de vencer', 'texto', txt || E'\n\nRenove no sistema, em Documentos da Cooperativa.');
  ELSIF _key = 'resumo' THEN
    SELECT 'Semana de ' || to_char(hoje, 'DD/MM/YYYY') || E'\n- Vendas em execução: ' || count(*) FILTER (WHERE etapa = 'alocado' AND is_active AND delivered_at IS NULL)
      || E'\n- Contratos sem produtor indicado: ' || count(*) FILTER (WHERE etapa = 'contrato' AND is_active AND delivered_at IS NULL)
      || E'\n- Demandas e pedidos em negociação: ' || count(*) FILTER (WHERE etapa IN ('demanda','pedido') AND encerrada_em IS NULL) INTO txt FROM public.contracts WHERE organization_id = _org;
    txt := txt || E'\n- Cooperados que entregam neste mês: ' || (SELECT count(*) FROM public.entregam_este_mes(_org))
      || E'\n- Cooperados com CAF a renovar ou pendente: ' || (SELECT count(*) FROM public.members m WHERE m.organization_id = _org AND m.status = 'active' AND public.caf_a_regularizar(m.caf_dap_number, m.caf_valid_until))
      || E'\n- Documentos vencidos ou que vencem em 45 dias: ' || (SELECT count(*) FROM public.cooperative_documents WHERE organization_id = _org AND expiry_date <= hoje + 45)
      || E'\n- Chamadas abertas no Radar: ' || (SELECT count(*) FROM public.radar_chamadas WHERE organization_id = _org AND confirmada AND status = 'aberto' AND prazo_final >= _agora);
    RETURN jsonb_build_object('titulo', 'Resumo da semana', 'texto', txt);
  END IF;
  RETURN NULL;
END $$;

-- Automações na hora de rodar. Com _reservar, registra a execução antes, para nunca enviar duas vezes.
CREATE OR REPLACE FUNCTION public.automacoes_devidas(_agora timestamptz DEFAULT now(), _reservar boolean DEFAULT false) RETURNS TABLE (run_id uuid, organization_id uuid, key text, emails text[], conteudo jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE a public.automations; hoje date := (_agora AT TIME ZONE 'America/Sao_Paulo')::date; hora timestamptz;
BEGIN
  FOR a IN SELECT x.* FROM public.automations x JOIN public.organizations o ON o.id = x.organization_id WHERE x.enabled AND coalesce(o.is_active, true) LOOP
    hora := public.automacao_horario(a.key, hoje);
    -- Nada sai depois das 20h, nem por um horário que já tinha passado quando foi ligada
    CONTINUE WHEN hora IS NULL OR _agora < hora OR _agora >= (hoje + time '20:00') AT TIME ZONE 'America/Sao_Paulo' OR a.enabled_at > hora;
    CONTINUE WHEN EXISTS (SELECT 1 FROM public.automation_runs r WHERE r.organization_id = a.organization_id AND r.key = a.key AND r.slot = hoje::text);
    conteudo := public.automacao_conteudo(a.organization_id, a.key, _agora, false);
    CONTINUE WHEN conteudo IS NULL OR (conteudo ? 'tipo' AND public.aviso_grupo(a.organization_id, conteudo->>'tipo', NULL, ARRAY(SELECT jsonb_array_elements_text(coalesce(conteudo->'ids', '[]'))::uuid)) = '[]');
    run_id := NULL;
    IF _reservar THEN
      INSERT INTO public.automation_runs (organization_id, key, slot, message, audience_label, refs)
      VALUES (a.organization_id, a.key, hoje::text, conteudo->>'texto', conteudo->>'rotulo', ARRAY(SELECT jsonb_array_elements_text(coalesce(conteudo->'refs', '[]'))::uuid))
      ON CONFLICT ON CONSTRAINT automation_runs_organization_id_key_slot_key DO NOTHING RETURNING id INTO run_id;
      CONTINUE WHEN run_id IS NULL;
    END IF;
    organization_id := a.organization_id; key := a.key; emails := a.emails;
    RETURN NEXT;
  END LOOP;
END $$;

-- WhatsApp que ficou na fila de avisos automáticos dos últimos 2 dias
CREATE OR REPLACE FUNCTION public.automacoes_fila() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT c.id FROM public.notification_campaigns c WHERE c.automation_key IS NOT NULL AND c.created_at > now() - interval '2 days'
    AND EXISTS (SELECT 1 FROM public.notification_whatsapp w WHERE w.campaign_id = c.id AND w.status = 'pendente') ORDER BY c.created_at
$$;

-- Situação de cada automação para a tela, com a mensagem de agora e quantas pessoas recebem
CREATE OR REPLACE FUNCTION public.automacoes_painel(_org uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.user_has_org_access(_org) THEN RAISE EXCEPTION 'Sem acesso a esta cooperativa.'; END IF;
  RETURN (SELECT jsonb_agg(jsonb_build_object('key', k, 'enabled', coalesce(a.enabled, false), 'emails', coalesce(a.emails, '{}'), 'min_fit', coalesce(a.min_fit, 70),
      'titulo', c->>'titulo', 'texto', c->>'texto', 'total', jsonb_array_length(g), 'app', (SELECT count(*) FROM jsonb_array_elements(g) p WHERE (p->>'app')::boolean), 'whatsapp', (SELECT count(*) FROM jsonb_array_elements(g) p WHERE p->>'whatsapp' IS NOT NULL)) ORDER BY ord)
    FROM unnest(ARRAY['producao','vespera','caf','compra','radar','documentos','resumo']) WITH ORDINALITY AS t(k, ord)
    LEFT JOIN public.automations a ON a.organization_id = _org AND a.key = k
    CROSS JOIN LATERAL (SELECT public.automacao_conteudo(_org, k, now(), true) AS c) x
    CROSS JOIN LATERAL (SELECT CASE WHEN c ? 'tipo' THEN public.aviso_grupo(_org, c->>'tipo', NULL, ARRAY(SELECT jsonb_array_elements_text(coalesce(c->'ids', '[]'))::uuid)) ELSE '[]' END AS g) y);
END $$;

CREATE OR REPLACE FUNCTION public.automacao_configurar(_org uuid, _key text, _enabled boolean, _emails text[], _min_fit integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE lista text[];
BEGIN
  IF NOT public.has_org_role(_org, 'manager') THEN RAISE EXCEPTION 'Só gerentes e administradores mudam as automações.'; END IF;
  SELECT coalesce(array_agg(DISTINCT lower(trim(e))), '{}') INTO lista FROM unnest(_emails) e WHERE trim(e) <> '';
  IF EXISTS (SELECT 1 FROM unnest(lista) e WHERE e !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$') THEN RAISE EXCEPTION 'Há um e-mail inválido na lista.'; END IF;
  IF cardinality(lista) > 20 THEN RAISE EXCEPTION 'Informe no máximo 20 e-mails.'; END IF;
  IF _enabled AND _key IN ('radar','documentos','resumo') AND lista = '{}' THEN RAISE EXCEPTION 'Informe ao menos um e-mail da equipe antes de ligar.'; END IF;
  INSERT INTO public.automations AS a (organization_id, key, enabled, enabled_at, emails, min_fit) VALUES (_org, _key, _enabled, CASE WHEN _enabled THEN now() END, lista, _min_fit)
  ON CONFLICT ON CONSTRAINT automations_pkey DO UPDATE SET enabled = excluded.enabled, emails = excluded.emails, min_fit = excluded.min_fit,
    enabled_at = CASE WHEN excluded.enabled AND a.enabled THEN a.enabled_at WHEN excluded.enabled THEN now() END;
END $$;

-- 3. Agendamento ---------------------------------------------------------------------------------
-- As funções chamadas conferem este código interno, que nunca sai do banco
-- A busca diária do Radar usa créditos de IA: começa desligada
ALTER TABLE public.radar_perfil ALTER COLUMN monitor_ativo SET DEFAULT false;
CREATE OR REPLACE FUNCTION public.chamar_funcao_agendada(_nome text, _cabecalho text, _corpo jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE tok text; base text;
BEGIN
  SELECT token INTO tok FROM public.radar_cron_token WHERE id = 1;
  SELECT functions_url INTO base FROM private.app_config WHERE id = 1;
  IF tok IS NOT NULL AND base IS NOT NULL THEN
    PERFORM net.http_post(url := base || '/' || _nome, headers := jsonb_build_object('Content-Type', 'application/json', _cabecalho, tok), body := _corpo, timeout_milliseconds := 60000);
  END IF;
END $$;
-- A cada 10 minutos, mas só acorda a função quando há algo a enviar
CREATE OR REPLACE FUNCTION public.automacoes_disparar() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.automacoes_devidas(now(), false)) OR ((now() AT TIME ZONE 'America/Sao_Paulo')::time BETWEEN '08:00' AND '20:00' AND EXISTS (SELECT 1 FROM public.automacoes_fila())) THEN
    PERFORM public.chamar_funcao_agendada('automacoes', 'x-cron-token', '{}');
  END IF;
END $$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['aviso_destinatarios(uuid,text,text,uuid[])','automacoes_painel(uuid)','automacao_configurar(uuid,text,boolean,text[],integer)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION public.%1$s TO authenticated, service_role', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['aviso_grupo(uuid,text,text,uuid[])','automacao_horario(text,date)','automacao_conteudo(uuid,text,timestamptz,boolean)','automacoes_devidas(timestamptz,boolean)','automacoes_fila()','chamar_funcao_agendada(text,text,jsonb)','automacoes_disparar()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated; GRANT EXECUTE ON FUNCTION public.%1$s TO service_role', f);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
    PERFORM cron.schedule('agronexo-automacoes', '*/10 * * * *', 'SELECT public.automacoes_disparar()');
    -- 6h07 em São Paulo: só para quem ligou a "Busca automática diária" no Radar
    PERFORM cron.schedule('agronexo-radar', '7 9 * * *', $c$SELECT public.chamar_funcao_agendada('radar-pnae', 'x-radar-cron', '{}')$c$);
  END IF;
END $$;
NOTIFY pgrst, 'reload schema';
