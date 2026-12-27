-- Etapa 3 (Vendas por etapas): rode depois de 02-clientes.sql. Pode rodar mais de uma vez.
-- Contrato existente vira etapa "contrato", ou "alocado" quando já tem produtor. Nenhum valor é alterado.
DO $$
DECLARE novo boolean := NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='contracts' AND column_name='etapa');
BEGIN
  ALTER TABLE public.contracts
    ADD COLUMN IF NOT EXISTS etapa text NOT NULL DEFAULT 'contrato',
    ADD COLUMN IF NOT EXISTS forma text NOT NULL DEFAULT 'Contrato',
    ADD COLUMN IF NOT EXISTS canal text,
    ADD COLUMN IF NOT EXISTS cliente_id uuid REFERENCES public.nfe_destinatarios(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS numero text,
    ADD COLUMN IF NOT EXISTS assinado_em date,
    ADD COLUMN IF NOT EXISTS chamada text,
    ADD COLUMN IF NOT EXISTS radar_chamada_id uuid REFERENCES public.radar_chamadas(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS prazo_resposta date,
    ADD COLUMN IF NOT EXISTS encerrada_em timestamptz;
  IF novo THEN
    UPDATE public.contracts c SET
      canal = CASE WHEN c.type IN ('PNAE','PAA') THEN c.type END,
      etapa = CASE WHEN EXISTS (
          SELECT 1 FROM public.contract_products p WHERE p.contract_id = c.id AND (
            EXISTS (SELECT 1 FROM public.contract_product_members m WHERE m.contract_product_id = p.id)
            OR EXISTS (SELECT 1 FROM public.production_contract_links l WHERE l.contract_product_id = p.id)))
        THEN 'alocado' ELSE 'contrato' END;
  END IF;
END $$;

ALTER TABLE public.contracts DROP CONSTRAINT IF EXISTS contracts_etapa_check;
ALTER TABLE public.contracts ADD CONSTRAINT contracts_etapa_check CHECK (etapa IN ('demanda','pedido','contrato','alocado'));
ALTER TABLE public.contracts DROP CONSTRAINT IF EXISTS contracts_forma_check;
ALTER TABLE public.contracts ADD CONSTRAINT contracts_forma_check CHECK (forma IN ('Contrato','Ordem de serviço','Cotação') AND (forma <> 'Cotação' OR etapa = 'demanda'));
ALTER TABLE public.contracts DROP CONSTRAINT IF EXISTS contracts_canal_check;
ALTER TABLE public.contracts ADD CONSTRAINT contracts_canal_check CHECK (canal IN ('PNAE','PAA','Institucional','Privado'));
-- Negociação nunca fica ativa: logística, estoque, conciliação e app do cliente só enxergam contratos ativos
ALTER TABLE public.contracts DROP CONSTRAINT IF EXISTS contracts_negociacao_inativa;
ALTER TABLE public.contracts ADD CONSTRAINT contracts_negociacao_inativa CHECK (etapa IN ('contrato','alocado') OR NOT is_active);
CREATE INDEX IF NOT EXISTS idx_contracts_cliente ON public.contracts (cliente_id);
CREATE INDEX IF NOT EXISTS idx_contracts_radar_chamada ON public.contracts (radar_chamada_id);

CREATE OR REPLACE FUNCTION public.contracts_vinculos_da_cooperativa() RETURNS trigger
LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF NEW.cliente_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.nfe_destinatarios d WHERE d.id = NEW.cliente_id AND d.organization_id = NEW.organization_id) THEN
    RAISE EXCEPTION 'Cliente não encontrado nesta cooperativa.';
  END IF;
  IF NEW.radar_chamada_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.radar_chamadas r WHERE r.id = NEW.radar_chamada_id AND r.organization_id = NEW.organization_id) THEN
    RAISE EXCEPTION 'Chamada não encontrada nesta cooperativa.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS contracts_vinculos ON public.contracts;
CREATE TRIGGER contracts_vinculos BEFORE INSERT OR UPDATE OF cliente_id, radar_chamada_id, organization_id ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.contracts_vinculos_da_cooperativa();

CREATE TABLE IF NOT EXISTS public.contract_product_months (
  contract_product_id uuid NOT NULL REFERENCES public.contract_products(id) ON DELETE CASCADE,
  mes date NOT NULL CHECK (extract(day FROM mes) = 1),
  quantity numeric NOT NULL CHECK (quantity > 0),
  organization_id uuid NOT NULL DEFAULT public.get_current_organization_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  PRIMARY KEY (contract_product_id, mes)
);
CREATE INDEX IF NOT EXISTS idx_contract_product_months_org ON public.contract_product_months (organization_id, mes);
ALTER TABLE public.contract_product_months ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Cooperativa gerencia" ON public.contract_product_months;
CREATE POLICY "Cooperativa gerencia" ON public.contract_product_months TO authenticated
  USING (public.user_has_org_access(organization_id))
  WITH CHECK (public.user_has_org_access(organization_id) AND EXISTS (
    SELECT 1 FROM public.contract_products p WHERE p.id = contract_product_id AND p.organization_id = contract_product_months.organization_id));
REVOKE ALL ON public.contract_product_months FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contract_product_months TO authenticated;
GRANT ALL ON public.contract_product_months TO service_role;

-- Grava venda, itens e meses de uma vez: ou entra tudo, ou nada.
CREATE OR REPLACE FUNCTION public.salvar_venda(_organization_id uuid, _id uuid, _dados jsonb, _itens jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE
  d public.contracts; antes public.contracts; it jsonb; item uuid; usado numeric; soma numeric; manter uuid[] := '{}'; r record;
BEGIN
  IF NOT public.user_has_org_access(_organization_id) THEN RAISE EXCEPTION 'Sem acesso a esta cooperativa.'; END IF;
  d := jsonb_populate_record(NULL::public.contracts, _dados);
  IF coalesce(trim(d.name), '') = '' THEN RAISE EXCEPTION 'Informe o nome da venda.'; END IF;

  IF _dados ? 'cliente_novo' THEN
    INSERT INTO public.nfe_destinatarios (organization_id, nome, documento, documento_tipo, municipio, uf)
    SELECT _organization_id, trim(c.nome), nullif(c.documento, ''), CASE WHEN length(c.documento) = 11 THEN 'cpf' ELSE 'cnpj' END, nullif(c.municipio, ''), nullif(c.uf, '')
    FROM jsonb_to_record(_dados->'cliente_novo') AS c(nome text, documento text, municipio text, uf text)
    RETURNING id INTO d.cliente_id;
  END IF;

  IF _id IS NULL THEN
    INSERT INTO public.contracts (organization_id, name, type, description, start_date, end_date, etapa, forma, canal, cliente_id, numero, assinado_em, chamada, radar_chamada_id, prazo_resposta, is_active)
    VALUES (_organization_id, trim(d.name), CASE WHEN d.canal IN ('PNAE','PAA') THEN d.canal ELSE 'Fornecimento' END, d.description, d.start_date, d.end_date,
      d.etapa, d.forma, d.canal, d.cliente_id, d.numero, d.assinado_em, d.chamada, d.radar_chamada_id, d.prazo_resposta, d.etapa IN ('contrato','alocado'))
    RETURNING * INTO antes;
  ELSE
    SELECT * INTO antes FROM public.contracts WHERE id = _id AND organization_id = _organization_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Venda não encontrada.'; END IF;
    -- Etapa e situação só mudam pelos botões da venda. O tipo antigo fica, a não ser que o canal mude.
    UPDATE public.contracts SET name = trim(d.name), description = d.description, start_date = d.start_date, end_date = d.end_date, canal = d.canal,
      type = CASE WHEN d.canal IS NOT DISTINCT FROM antes.canal OR d.canal IS NULL THEN antes.type WHEN d.canal IN ('PNAE','PAA') THEN d.canal ELSE 'Fornecimento' END,
      cliente_id = d.cliente_id, numero = d.numero, assinado_em = d.assinado_em, chamada = d.chamada, prazo_resposta = d.prazo_resposta
    WHERE id = _id;
  END IF;

  FOR it IN SELECT * FROM jsonb_array_elements(_itens) LOOP
    IF coalesce((it->>'quantity')::numeric, 0) <= 0 THEN RAISE EXCEPTION 'Informe a quantidade de %.', it->>'product_type'; END IF;
    IF it->>'id' IS NULL THEN
      INSERT INTO public.contract_products (organization_id, contract_id, product_type, unit, quantity, value_per_unit, notes)
      VALUES (_organization_id, antes.id, it->>'product_type', it->>'unit', (it->>'quantity')::numeric, coalesce((it->>'value_per_unit')::numeric, 0), it->>'notes')
      RETURNING id INTO item;
    ELSE
      SELECT p.id, p.used_quantity INTO item, usado FROM public.contract_products p WHERE p.id = (it->>'id')::uuid AND p.contract_id = antes.id FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'O item % foi alterado por outra pessoa. Abra a venda de novo.', it->>'product_type'; END IF;
      IF (it->>'quantity')::numeric < usado THEN RAISE EXCEPTION '% já tem % % entregues. A quantidade não pode ser menor.', it->>'product_type', trim_scale(usado), it->>'unit'; END IF;
      UPDATE public.contract_products SET product_type = it->>'product_type', unit = it->>'unit', quantity = (it->>'quantity')::numeric,
        value_per_unit = coalesce((it->>'value_per_unit')::numeric, 0), notes = it->>'notes' WHERE id = item;
      DELETE FROM public.contract_product_months WHERE contract_product_id = item;
    END IF;
    manter := manter || item;
    INSERT INTO public.contract_product_months (contract_product_id, mes, quantity, organization_id)
    SELECT item, m.key::date, m.value::numeric, _organization_id FROM jsonb_each_text(coalesce(it->'meses', '{}')) m WHERE m.value::numeric > 0;
    SELECT sum(quantity) INTO soma FROM public.contract_product_months WHERE contract_product_id = item;
    IF abs(soma - (it->>'quantity')::numeric) > 0.005 THEN RAISE EXCEPTION 'A soma dos meses de % não bate com a quantidade total.', it->>'product_type'; END IF;
  END LOOP;

  FOR r IN SELECT p.id, p.product_type, p.used_quantity FROM public.contract_products p WHERE p.contract_id = antes.id AND NOT p.id = ANY(manter) LOOP
    IF r.used_quantity > 0 OR EXISTS (SELECT 1 FROM public.production_contract_links l WHERE l.contract_product_id = r.id) THEN
      RAISE EXCEPTION '% já tem produção vinculada ou entregue e não pode ser removido.', r.product_type;
    END IF;
    DELETE FROM public.contract_products WHERE id = r.id;
  END LOOP;

  -- Valor do documento, quando informado; senão, a soma dos itens
  UPDATE public.contracts SET total_value = coalesce(d.total_value, (SELECT round(sum(p.total_value), 2) FROM public.contract_products p WHERE p.contract_id = antes.id)) WHERE id = antes.id;
  RETURN antes.id;
END $$;
REVOKE ALL ON FUNCTION public.salvar_venda(uuid, uuid, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_venda(uuid, uuid, jsonb, jsonb) TO authenticated;
