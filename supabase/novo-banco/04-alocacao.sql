-- Etapa 4 (Alocação de produtores): rode depois de 03-vendas.sql. Pode rodar mais de uma vez.

-- Ligações repetidas entre as mesmas tabelas: a API recusa consultas que passam por elas ("more than one relationship").
-- Fica uma só, com o nome padrão (..._fkey). Se uma das duas apaga em cascata, a que fica também apaga, como já acontecia.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT f.conrelid::regclass AS tabela, f.confrelid::regclass AS destino, f.conname AS fica, d.conname AS sai, a.attname AS coluna, b.attname AS chave, f.confdeltype <> 'c' AND d.confdeltype = 'c' AS recriar
    FROM pg_constraint f
    JOIN pg_constraint d ON d.contype = 'f' AND d.conrelid = f.conrelid AND d.confrelid = f.confrelid AND d.conkey = f.conkey AND d.confkey = f.confkey AND d.conname LIKE 'fk\_%'
    JOIN pg_attribute a ON a.attrelid = f.conrelid AND a.attnum = f.conkey[1]
    JOIN pg_attribute b ON b.attrelid = f.confrelid AND b.attnum = f.confkey[1]
    WHERE f.contype = 'f' AND f.connamespace = 'public'::regnamespace AND f.conname LIKE '%\_fkey' AND array_length(f.conkey, 1) = 1
  LOOP
    IF r.recriar THEN
      EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I, ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %s(%I) ON DELETE CASCADE', r.tabela, r.fica, r.fica, r.coluna, r.destino, r.chave);
    END IF;
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tabela, r.sai);
  END LOOP;
END $$;

-- Ligações que faltavam: pedidos de clientes e entregas por rota não carregavam
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'client_delivery_requests_delivery_point_id_fkey') THEN
    ALTER TABLE public.client_delivery_requests ADD CONSTRAINT client_delivery_requests_delivery_point_id_fkey FOREIGN KEY (delivery_point_id) REFERENCES public.delivery_points(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'delivery_route_items_delivery_route_id_fkey') THEN
    ALTER TABLE public.delivery_route_items ADD CONSTRAINT delivery_route_items_delivery_route_id_fkey FOREIGN KEY (delivery_route_id) REFERENCES public.delivery_routes_out(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Produtores já indicados continuam indicados, sem quantidade por mês.
ALTER TABLE public.contract_product_members DROP CONSTRAINT IF EXISTS contract_product_members_contract_product_id_unique;

-- Só aponta para contract_product_members: uma segunda ligação direta com o item deixaria as consultas da API ambíguas
CREATE TABLE IF NOT EXISTS public.contract_product_member_months (
  contract_product_id uuid NOT NULL,
  member_id uuid NOT NULL,
  mes date NOT NULL CHECK (extract(day FROM mes) = 1),
  quantity numeric NOT NULL CHECK (quantity > 0 AND quantity < 1e12),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  PRIMARY KEY (contract_product_id, member_id, mes),
  FOREIGN KEY (contract_product_id, member_id) REFERENCES public.contract_product_members (contract_product_id, member_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_cpmm_org ON public.contract_product_member_months (organization_id, mes);
ALTER TABLE public.contract_product_member_months ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Cooperativa consulta" ON public.contract_product_member_months;
CREATE POLICY "Cooperativa consulta" ON public.contract_product_member_months FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));
-- Gravação só por salvar_alocacao, que confere as regras
REVOKE ALL ON public.contract_product_member_months FROM anon, authenticated;
GRANT SELECT ON public.contract_product_member_months TO authenticated;
GRANT ALL ON public.contract_product_member_months TO service_role;

-- Mesma regra de productKey (src/utils/productKey.ts)
CREATE OR REPLACE FUNCTION public.chave_produto(_nome text, _unidade text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  WITH t AS (SELECT btrim(lower(regexp_replace(normalize(coalesce(_nome, ''), NFD), '[\u0300-\u036f]', '', 'g'))) AS n,
                    btrim(lower(regexp_replace(normalize(coalesce(nullif(_unidade, ''), 'kg'), NFD), '[\u0300-\u036f]', '', 'g'))) AS u)
  SELECT regexp_replace(n, '\s+', ' ', 'g') || '|' || CASE
    WHEN u IN ('quilo','quilos','kilo') THEN 'kg'
    WHEN u IN ('und','unid','unidade','unidades','uni') THEN 'un'
    WHEN u IN ('maco','macos') THEN 'mc'
    WHEN u = 'duzia' THEN 'dz'
    WHEN u IN ('litro','litros') THEN 'l'
    ELSE u END FROM t
$$;

-- Onde a soma das vendas do cooperado passa da previsão dele. Conta contratos ativos e já entregues.
CREATE OR REPLACE FUNCTION public.saldo_estourado(_contract_id uuid) RETURNS TABLE (member_id uuid, chave text, mes date, previsto numeric, comprometido numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH venda AS (
    SELECT DISTINCT a.organization_id AS org, a.member_id, public.chave_produto(p.product_type, p.unit) AS chave, a.mes
    FROM public.contract_product_member_months a JOIN public.contract_products p ON p.id = a.contract_product_id
    WHERE p.contract_id = _contract_id
  ), usado AS (
    SELECT v.member_id, v.chave, v.mes, v.org, sum(a.quantity) AS q
    FROM venda v
    JOIN public.contract_product_member_months a ON a.organization_id = v.org AND a.member_id = v.member_id AND a.mes = v.mes
    JOIN public.contract_products p ON p.id = a.contract_product_id AND public.chave_produto(p.product_type, p.unit) = v.chave
    JOIN public.contracts c ON c.id = p.contract_id AND (c.is_active OR c.delivered_at IS NOT NULL OR c.id = _contract_id)
    GROUP BY 1, 2, 3, 4
  )
  SELECT u.member_id, u.chave, u.mes, coalesce(m.q, 0), u.q FROM usado u
  LEFT JOIN LATERAL (
    SELECT sum(m.estimated_quantity) AS q FROM public.member_production_plan m
    WHERE m.organization_id = u.org AND m.member_id = u.member_id AND m.year = extract(year FROM u.mes) AND m.month = extract(month FROM u.mes)
      AND public.chave_produto(m.product_type, m.unit) = u.chave) m ON true
  WHERE u.q > coalesce(m.q, 0) + 0.005
$$;

-- Grava os produtores de todos os itens da venda de uma vez: ou entra tudo, ou nada.
-- _alocacoes: [{"contract_product_id", "member_id", "meses": {"2027-02-01": 10}}]
CREATE OR REPLACE FUNCTION public.salvar_alocacao(_contract_id uuid, _alocacoes jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE v public.contracts; r record; cresceu text[];
BEGIN
  SELECT * INTO v FROM public.contracts WHERE id = _contract_id FOR UPDATE;
  IF NOT FOUND OR NOT public.user_has_org_access(v.organization_id) THEN RAISE EXCEPTION 'Venda não encontrada.'; END IF;
  IF v.etapa NOT IN ('contrato','alocado') OR NOT v.is_active OR v.delivered_at IS NOT NULL THEN RAISE EXCEPTION 'Só dá para indicar produtores em contrato ativo.'; END IF;
  -- Duas vendas não podem usar o mesmo saldo ao mesmo tempo
  PERFORM pg_advisory_xact_lock(hashtextextended('alocacao' || v.organization_id::text, 0));

  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(_alocacoes) AS n(contract_product_id uuid, member_id uuid)
      WHERE NOT EXISTS (SELECT 1 FROM public.contract_products p WHERE p.id = n.contract_product_id AND p.contract_id = _contract_id)
         OR NOT EXISTS (SELECT 1 FROM public.members m WHERE m.id = n.member_id AND m.organization_id = v.organization_id)) THEN
    RAISE EXCEPTION 'Um item ou produtor foi alterado por outra pessoa. Abra a venda de novo.';
  END IF;

  -- O que aumenta em relação ao que estava gravado; só isso precisa passar pelas regras de entrada
  SELECT coalesce(array_agg(n.member_id || '|' || public.chave_produto(p.product_type, p.unit) || '|' || q.mes), '{}') INTO cresceu
  FROM jsonb_to_recordset(_alocacoes) AS n(contract_product_id uuid, member_id uuid, meses jsonb)
  JOIN public.contract_products p ON p.id = n.contract_product_id
  CROSS JOIN LATERAL (SELECT key::date AS mes, value::numeric AS q FROM jsonb_each_text(coalesce(n.meses, '{}'))) q
  LEFT JOIN public.contract_product_member_months a ON a.contract_product_id = n.contract_product_id AND a.member_id = n.member_id AND a.mes = q.mes
  WHERE q.q > coalesce(a.quantity, 0) + 0.005;

  FOR r IN SELECT DISTINCT m.name, m.status, m.caf_dap_number, m.caf_valid_until
      FROM jsonb_to_recordset(_alocacoes) AS n(contract_product_id uuid, member_id uuid) JOIN public.members m ON m.id = n.member_id
      WHERE EXISTS (SELECT 1 FROM unnest(cresceu) k WHERE k LIKE n.member_id || '|%')
         OR NOT EXISTS (SELECT 1 FROM public.contract_product_members x WHERE x.contract_product_id = n.contract_product_id AND x.member_id = n.member_id) LOOP
    IF r.status IS DISTINCT FROM 'active' THEN RAISE EXCEPTION '% está inativo e não pode entrar na venda.', r.name; END IF;
    IF coalesce(v.canal, v.type) IN ('PNAE','PAA') AND public.caf_pendente(r.caf_dap_number, r.caf_valid_until) THEN
      RAISE EXCEPTION '% está com a CAF pendente e não pode entrar em venda do %.', r.name, coalesce(v.canal, v.type);
    END IF;
  END LOOP;

  DELETE FROM public.contract_product_member_months a USING public.contract_products p WHERE p.id = a.contract_product_id AND p.contract_id = _contract_id;
  DELETE FROM public.contract_product_members x USING public.contract_products p WHERE p.id = x.contract_product_id AND p.contract_id = _contract_id
    AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(_alocacoes) AS n(contract_product_id uuid, member_id uuid) WHERE n.contract_product_id = x.contract_product_id AND n.member_id = x.member_id);
  -- Um comando só: o aviso no celular sai uma vez por produtor, com todos os produtos
  INSERT INTO public.contract_product_members (contract_product_id, member_id, organization_id)
  SELECT DISTINCT n.contract_product_id, n.member_id, v.organization_id FROM jsonb_to_recordset(_alocacoes) AS n(contract_product_id uuid, member_id uuid)
  WHERE NOT EXISTS (SELECT 1 FROM public.contract_product_members x WHERE x.contract_product_id = n.contract_product_id AND x.member_id = n.member_id);
  INSERT INTO public.contract_product_member_months (contract_product_id, member_id, mes, quantity, organization_id)
  SELECT n.contract_product_id, n.member_id, q.key::date, q.value::numeric, v.organization_id
  FROM jsonb_to_recordset(_alocacoes) AS n(contract_product_id uuid, member_id uuid, meses jsonb), jsonb_each_text(coalesce(n.meses, '{}')) q
  WHERE q.value::numeric <> 0;

  PERFORM public.conferir_soma_alocada(_contract_id);
  FOR r IN SELECT s.*, m.name FROM public.saldo_estourado(_contract_id) s JOIN public.members m ON m.id = s.member_id
      WHERE s.member_id || '|' || s.chave || '|' || s.mes = ANY(cresceu) ORDER BY s.mes, m.name LIMIT 1 LOOP
    RAISE EXCEPTION '% não tem saldo de % em %: previsão de %, comprometido %.', r.name, split_part(r.chave, '|', 1), to_char(r.mes, 'MM/YYYY'), trim_scale(r.previsto), trim_scale(r.comprometido);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.caf_pendente(_numero text, _validade date) RETURNS boolean
LANGUAGE sql STABLE SET search_path TO '' AS $$
  SELECT coalesce(btrim(_numero), '') = '' OR coalesce(_validade < (now() AT TIME ZONE 'America/Sao_Paulo')::date, false)
$$;

CREATE OR REPLACE FUNCTION public.conferir_soma_alocada(_contract_id uuid) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.product_type, a.mes, sum(a.quantity) AS q, coalesce(max(m.quantity), 0) AS pedido
      FROM public.contract_product_member_months a JOIN public.contract_products p ON p.id = a.contract_product_id
      LEFT JOIN public.contract_product_months m ON m.contract_product_id = a.contract_product_id AND m.mes = a.mes
      WHERE p.contract_id = _contract_id GROUP BY a.contract_product_id, p.product_type, a.mes
      HAVING sum(a.quantity) > coalesce(max(m.quantity), 0) + 0.005 ORDER BY a.mes LIMIT 1 LOOP
    RAISE EXCEPTION 'Os produtores de % somam % em %, e a venda tem %. Ajuste os produtores primeiro.', r.product_type, trim_scale(r.q), to_char(r.mes, 'MM/YYYY'), trim_scale(r.pedido);
  END LOOP;
END $$;

-- Editar a venda não pode deixar a alocação inválida. salvar_venda termina atualizando total_value, depois dos meses.
CREATE OR REPLACE FUNCTION public.contracts_confere_alocacao() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r record;
BEGIN
  PERFORM public.conferir_soma_alocada(NEW.id);
  IF NEW.canal IS DISTINCT FROM OLD.canal AND NEW.canal IN ('PNAE','PAA') THEN
    FOR r IN SELECT m.name FROM public.contract_product_members x JOIN public.contract_products p ON p.id = x.contract_product_id JOIN public.members m ON m.id = x.member_id
        WHERE p.contract_id = NEW.id AND public.caf_pendente(m.caf_dap_number, m.caf_valid_until) LIMIT 1 LOOP
      RAISE EXCEPTION '% está com a CAF pendente. Retire da venda antes de mudar o canal para %.', r.name, NEW.canal;
    END LOOP;
  END IF;
  IF NEW.is_active AND NOT OLD.is_active AND OLD.delivered_at IS NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('alocacao' || NEW.organization_id::text, 0));
    FOR r IN SELECT m.name, s.mes FROM public.saldo_estourado(NEW.id) s JOIN public.members m ON m.id = s.member_id LIMIT 1 LOOP
      RAISE EXCEPTION 'A produção de % em % já foi comprometida com outra venda.', r.name, to_char(r.mes, 'MM/YYYY');
    END LOOP;
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS contracts_confere_alocacao ON public.contracts;
CREATE TRIGGER contracts_confere_alocacao AFTER UPDATE OF total_value, canal, is_active ON public.contracts FOR EACH ROW EXECUTE FUNCTION public.contracts_confere_alocacao();

CREATE OR REPLACE FUNCTION public.item_alocado_nao_troca_produto() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  -- Profundidade maior que 1: o produto foi renomeado no cadastro, e a previsão é renomeada junto
  IF pg_trigger_depth() = 1 AND public.chave_produto(NEW.product_type, NEW.unit) <> public.chave_produto(OLD.product_type, OLD.unit)
     AND EXISTS (SELECT 1 FROM public.contract_product_member_months a WHERE a.contract_product_id = NEW.id) THEN
    RAISE EXCEPTION '% já tem produtores indicados. Retire os produtores antes de trocar o produto.', OLD.product_type;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS item_alocado_nao_troca_produto ON public.contract_products;
CREATE TRIGGER item_alocado_nao_troca_produto BEFORE UPDATE OF product_type, unit ON public.contract_products FOR EACH ROW EXECUTE FUNCTION public.item_alocado_nao_troca_produto();

-- Renomear produto: agora leva a previsão junto e só mexe na própria cooperativa
CREATE OR REPLACE FUNCTION public.update_product_references() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE member_production SET product_type = NEW.name WHERE product_type = OLD.name AND organization_id = NEW.organization_id;
  UPDATE contract_products SET product_type = NEW.name WHERE product_type = OLD.name AND organization_id = NEW.organization_id;
  UPDATE crops SET product_type = NEW.name WHERE product_type = OLD.name AND organization_id = NEW.organization_id;
  UPDATE stock_items SET product_type = NEW.name WHERE product_type = OLD.name AND organization_id = NEW.organization_id;
  UPDATE member_production_plan p SET product_type = NEW.name WHERE product_type = OLD.name AND organization_id = NEW.organization_id
    AND NOT EXISTS (SELECT 1 FROM member_production_plan x WHERE x.member_id = p.member_id AND x.year = p.year AND x.month = p.month AND x.product_type = NEW.name);
  RETURN NEW;
END $$;

-- Um aviso por produtor a cada gravação, em vez de um por item
DROP TRIGGER IF EXISTS trg_notify_contract_product_member_linked ON public.contract_product_members;
CREATE OR REPLACE FUNCTION public.notify_contract_product_member_linked() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT n.member_id, c.id AS contract_id, c.organization_id, c.name, string_agg(DISTINCT cp.product_type, ', ') AS produtos
      FROM novos n JOIN contract_products cp ON cp.id = n.contract_product_id JOIN contracts c ON c.id = cp.contract_id
      GROUP BY n.member_id, c.id LOOP
    PERFORM trigger_send_push(ARRAY[r.member_id], r.organization_id, 'Você foi incluído em uma venda',
      'Você vai fornecer ' || r.produtos || ' para: ' || r.name || '.', 'contract', '/app/contratos', jsonb_build_object('contract_id', r.contract_id));
  END LOOP;
  RETURN NULL;
END $$;
CREATE TRIGGER trg_notify_contract_product_member_linked AFTER INSERT ON public.contract_product_members
  REFERENCING NEW TABLE AS novos FOR EACH STATEMENT EXECUTE FUNCTION public.notify_contract_product_member_linked();

REVOKE ALL ON FUNCTION public.chave_produto(text, text), public.caf_pendente(text, date), public.saldo_estourado(uuid), public.conferir_soma_alocada(uuid),
  public.contracts_confere_alocacao(), public.item_alocado_nao_troca_produto(), public.notify_contract_product_member_linked(), public.update_product_references(),
  public.salvar_alocacao(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.salvar_alocacao(uuid, jsonb) TO authenticated;
NOTIFY pgrst, 'reload schema';
