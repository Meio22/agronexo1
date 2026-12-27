-- Etapa 5 (Compras coletivas): rode depois de 04-alocacao.sql. Pode rodar mais de uma vez.

ALTER TABLE public.purchase_campaigns
  ADD COLUMN IF NOT EXISTS choice_reason text,
  ADD COLUMN IF NOT EXISTS final_freight numeric(14,2),
  ADD COLUMN IF NOT EXISTS final_total numeric(14,2),
  ADD COLUMN IF NOT EXISTS notified_at timestamptz;

ALTER TABLE public.purchase_campaign_quotes
  ADD COLUMN IF NOT EXISTS freight numeric(14,2) DEFAULT 0 NOT NULL,
  ADD COLUMN IF NOT EXISTS file_path text,
  ADD COLUMN IF NOT EXISTS file_name text;

ALTER TABLE public.purchase_campaign_adhesions
  ADD COLUMN IF NOT EXISTS amount_due numeric(14,2),
  ADD COLUMN IF NOT EXISTS payment_status text DEFAULT 'pendente' NOT NULL,
  ADD COLUMN IF NOT EXISTS paid_at date;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'purchase_campaign_quotes_valores_check') THEN
    ALTER TABLE public.purchase_campaign_quotes ADD CONSTRAINT purchase_campaign_quotes_valores_check CHECK (unit_price > 0 AND freight >= 0 AND coalesce(delivery_days, 0) >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'purchase_campaign_adhesions_payment_check') THEN
    -- descontar: a cooperativa abate do próximo repasse
    ALTER TABLE public.purchase_campaign_adhesions ADD CONSTRAINT purchase_campaign_adhesions_payment_check CHECK (payment_status IN ('pendente','pago','descontar'));
  END IF;
END $$;

-- Fornecedor escolhido, totais e rateio só mudam pelas funções abaixo
REVOKE ALL ON public.purchase_campaigns, public.purchase_campaign_quotes, public.purchase_campaign_adhesions FROM anon, authenticated;
GRANT SELECT, DELETE ON public.purchase_campaigns, public.purchase_campaign_quotes, public.purchase_campaign_adhesions TO authenticated;
GRANT INSERT (id, organization_id, name, description, photo_url, unit, estimated_price, min_quantity, max_quantity, min_total_quantity, starts_at, ends_at, status, created_by),
      UPDATE (name, description, photo_url, unit, estimated_price, min_quantity, max_quantity, min_total_quantity, starts_at, ends_at, status) ON public.purchase_campaigns TO authenticated;
GRANT INSERT (id, campaign_id, organization_id, supplier_name, supplier_contact, unit_price, freight, delivery_days, payment_terms, notes, file_path, file_name),
      UPDATE (supplier_name, supplier_contact, unit_price, freight, delivery_days, payment_terms, notes, file_path, file_name) ON public.purchase_campaign_quotes TO authenticated;
GRANT INSERT (id, campaign_id, member_id, organization_id, quantity, notes),
      UPDATE (quantity, notes, payment_status) ON public.purchase_campaign_adhesions TO authenticated;

CREATE OR REPLACE FUNCTION public.compra_confere_situacao() RETURNS trigger
LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- A cooperativa inteira sendo apagada não trava
    IF EXISTS (SELECT 1 FROM public.organizations WHERE id = OLD.organization_id)
       AND EXISTS (SELECT 1 FROM public.purchase_campaign_adhesions WHERE campaign_id = OLD.id AND payment_status <> 'pendente') THEN
      RAISE EXCEPTION 'Esta compra já tem pagamento registrado e não pode ser excluída.';
    END IF;
    RETURN OLD;
  END IF;
  -- As funções escolher_fornecedor e reabrir_compra rodam com outro usuário
  IF current_user IN ('authenticated','service_role') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status = 'fechada' THEN RAISE EXCEPTION 'Escolha um orçamento para definir o fornecedor.'; END IF;
    ELSIF NEW.status IS DISTINCT FROM OLD.status AND 'fechada' IN (NEW.status, OLD.status) THEN
      RAISE EXCEPTION '%', CASE WHEN OLD.status = 'fechada' THEN 'O fornecedor já foi definido. Use Trocar fornecedor para reabrir.' ELSE 'Escolha um orçamento para definir o fornecedor.' END;
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.unit IS DISTINCT FROM OLD.unit AND EXISTS (SELECT 1 FROM public.purchase_campaign_adhesions WHERE campaign_id = NEW.id) THEN
    RAISE EXCEPTION 'A unidade não pode mudar depois que alguém aderiu.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS compra_confere_situacao ON public.purchase_campaigns;
CREATE TRIGGER compra_confere_situacao BEFORE INSERT OR UPDATE OR DELETE ON public.purchase_campaigns FOR EACH ROW EXECUTE FUNCTION public.compra_confere_situacao();

CREATE OR REPLACE FUNCTION public.compra_confere_adesao() RETURNS trigger
LANGUAGE plpgsql SET search_path TO '' AS $$
DECLARE c public.purchase_campaigns;
BEGIN
  -- FOR SHARE: ninguém adere no mesmo instante em que o lote é fechado
  SELECT * INTO c FROM public.purchase_campaigns WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.campaign_id ELSE NEW.campaign_id END FOR SHARE;
  IF NOT FOUND THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF; -- a compra inteira está sendo apagada
    RAISE EXCEPTION 'Compra coletiva não encontrada.';
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF c.status = 'fechada' AND EXISTS (SELECT 1 FROM public.organizations WHERE id = c.organization_id) THEN
      RAISE EXCEPTION 'Há uma compra coletiva com fornecedor definido (%) que inclui este cooperado. A adesão não pode ser removida.', c.name;
    ELSIF c.status NOT IN ('rascunho','aberta','cancelada') AND current_user IN ('authenticated','service_role') THEN
      RAISE EXCEPTION 'O lote já foi fechado. Reabra as adesões para mudar.';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'INSERT' OR NEW.quantity IS DISTINCT FROM OLD.quantity THEN
    IF c.status NOT IN ('rascunho','aberta') THEN RAISE EXCEPTION 'O lote já foi fechado. Reabra as adesões para mudar.'; END IF;
    IF NEW.quantity < c.min_quantity THEN RAISE EXCEPTION 'O mínimo por cooperado é % %.', replace(trim_scale(c.min_quantity)::text, '.', ','), c.unit; END IF;
    IF NEW.quantity > c.max_quantity THEN RAISE EXCEPTION 'O máximo por cooperado é % %.', replace(trim_scale(c.max_quantity)::text, '.', ','), c.unit; END IF;
  END IF;
  IF TG_OP = 'INSERT' AND (NEW.organization_id <> c.organization_id OR NOT EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.organization_id = c.organization_id)) THEN
    RAISE EXCEPTION 'O cooperado não é desta cooperativa.';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
    IF c.status <> 'fechada' THEN RAISE EXCEPTION 'O pagamento só pode ser registrado depois de definir o fornecedor.'; END IF;
    NEW.paid_at := CASE WHEN NEW.payment_status = 'pago' THEN (now() AT TIME ZONE 'America/Sao_Paulo')::date END;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS compra_confere_adesao ON public.purchase_campaign_adhesions;
CREATE TRIGGER compra_confere_adesao BEFORE INSERT OR UPDATE OR DELETE ON public.purchase_campaign_adhesions FOR EACH ROW EXECUTE FUNCTION public.compra_confere_adesao();

CREATE OR REPLACE FUNCTION public.compra_confere_orcamento() RETURNS trigger
LANGUAGE plpgsql SET search_path TO '' AS $$
DECLARE c public.purchase_campaigns;
BEGIN
  IF current_user NOT IN ('authenticated','service_role') THEN RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END; END IF;
  SELECT * INTO c FROM public.purchase_campaigns WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.campaign_id ELSE NEW.campaign_id END FOR SHARE;
  IF NOT FOUND OR (TG_OP <> 'DELETE' AND NEW.organization_id <> c.organization_id) THEN RAISE EXCEPTION 'Compra coletiva não encontrada.'; END IF;
  IF c.status = 'fechada' THEN RAISE EXCEPTION 'O fornecedor já foi definido. Use Trocar fornecedor para reabrir.'; END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
DROP TRIGGER IF EXISTS compra_confere_orcamento ON public.purchase_campaign_quotes;
CREATE TRIGGER compra_confere_orcamento BEFORE INSERT OR UPDATE OR DELETE ON public.purchase_campaign_quotes FOR EACH ROW EXECUTE FUNCTION public.compra_confere_orcamento();

-- Define o fornecedor e divide o total (preço x volume + frete) entre os cooperados, sem sobrar nem faltar centavo
CREATE OR REPLACE FUNCTION public.escolher_fornecedor(_quote_id uuid, _motivo text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.purchase_campaigns; o public.purchase_campaign_quotes; volume numeric; total numeric; menor numeric;
BEGIN
  SELECT p.* INTO c FROM public.purchase_campaigns p WHERE p.id = (SELECT q.campaign_id FROM public.purchase_campaign_quotes q WHERE q.id = _quote_id) FOR UPDATE;
  IF NOT FOUND OR NOT public.user_has_org_access(c.organization_id) THEN RAISE EXCEPTION 'Orçamento não encontrado.'; END IF;
  SELECT * INTO o FROM public.purchase_campaign_quotes WHERE id = _quote_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Orçamento não encontrado.'; END IF;
  IF c.status NOT IN ('encerrada','cotando') THEN RAISE EXCEPTION 'Feche o lote antes de escolher o fornecedor.'; END IF;
  SELECT sum(quantity) INTO volume FROM public.purchase_campaign_adhesions WHERE campaign_id = c.id;
  IF volume IS NULL THEN RAISE EXCEPTION 'Nenhum cooperado aderiu a esta compra.'; END IF;

  total := round(o.unit_price * volume, 2) + o.freight;
  SELECT min(round(unit_price * volume, 2) + freight) INTO menor FROM public.purchase_campaign_quotes WHERE campaign_id = c.id;
  IF total > menor AND coalesce(btrim(_motivo), '') = '' THEN RAISE EXCEPTION 'Este não é o menor custo total. Informe o motivo da escolha.'; END IF;

  WITH parte AS (SELECT id, total * 100 * quantity / volume AS exato FROM public.purchase_campaign_adhesions WHERE campaign_id = c.id),
  ordem AS (SELECT id, floor(exato) AS centavos, row_number() OVER (ORDER BY exato - floor(exato) DESC, id) AS n, total * 100 - sum(floor(exato)) OVER () AS sobra FROM parte)
  UPDATE public.purchase_campaign_adhesions a SET amount_due = (r.centavos + CASE WHEN r.n <= r.sobra THEN 1 ELSE 0 END) / 100 FROM ordem r WHERE a.id = r.id;

  UPDATE public.purchase_campaign_quotes SET is_winner = (id = _quote_id) WHERE campaign_id = c.id;
  UPDATE public.purchase_campaigns SET status = 'fechada', winning_quote_id = _quote_id, final_price = o.unit_price, final_freight = o.freight, final_total = total,
    choice_reason = nullif(btrim(_motivo), ''), notified_at = NULL WHERE id = c.id;
END $$;

CREATE OR REPLACE FUNCTION public.reabrir_compra(_campaign_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.purchase_campaigns;
BEGIN
  SELECT * INTO c FROM public.purchase_campaigns WHERE id = _campaign_id FOR UPDATE;
  IF NOT FOUND OR NOT public.user_has_org_access(c.organization_id) THEN RAISE EXCEPTION 'Compra coletiva não encontrada.'; END IF;
  IF c.status <> 'fechada' THEN RAISE EXCEPTION 'Esta compra ainda não tem fornecedor definido.'; END IF;
  -- Trava as adesões: um pagamento registrado agora mesmo também conta
  PERFORM 1 FROM public.purchase_campaign_adhesions WHERE campaign_id = c.id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.purchase_campaign_adhesions WHERE campaign_id = c.id AND payment_status <> 'pendente') THEN
    RAISE EXCEPTION 'Já há pagamento registrado. Volte todos para Em aberto antes de trocar o fornecedor.';
  END IF;
  UPDATE public.purchase_campaign_adhesions SET amount_due = NULL WHERE campaign_id = c.id;
  UPDATE public.purchase_campaign_quotes SET is_winner = false WHERE campaign_id = c.id AND is_winner;
  UPDATE public.purchase_campaigns SET status = 'cotando', winning_quote_id = NULL, final_price = NULL, final_freight = NULL, final_total = NULL, choice_reason = NULL, notified_at = NULL WHERE id = c.id;
END $$;

-- Avisa cada cooperado com o valor dele. Devolve quantos foram avisados.
CREATE OR REPLACE FUNCTION public.avisar_compra(_campaign_id uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.purchase_campaigns; o public.purchase_campaign_quotes; r record; n integer := 0;
BEGIN
  SELECT * INTO c FROM public.purchase_campaigns WHERE id = _campaign_id FOR UPDATE;
  IF NOT FOUND OR NOT public.user_has_org_access(c.organization_id) THEN RAISE EXCEPTION 'Compra coletiva não encontrada.'; END IF;
  IF c.status <> 'fechada' THEN RAISE EXCEPTION 'Defina o fornecedor antes de avisar.'; END IF;
  SELECT * INTO o FROM public.purchase_campaign_quotes WHERE id = c.winning_quote_id;
  FOR r IN SELECT * FROM public.purchase_campaign_adhesions WHERE campaign_id = c.id LOOP
    PERFORM public.trigger_send_push(ARRAY[r.member_id], c.organization_id, 'Compra coletiva definida: ' || c.name,
      'Fechamos com ' || o.supplier_name || '. Sua parte: R$ ' || translate(to_char(r.amount_due, 'FM999,999,999,990.00'), ',.', '.,')
        || CASE WHEN c.final_freight > 0 THEN ', com o frete' ELSE '' END || '.' || coalesce(' Entrega em até ' || o.delivery_days || ' dias.', ''),
      'campaign', '/app/compras', jsonb_build_object('campaign_id', c.id));
    n := n + 1;
  END LOOP;
  UPDATE public.purchase_campaigns SET notified_at = now() WHERE id = c.id;
  RETURN n;
END $$;

-- Reabrir adesões não pode chegar ao celular como compra nova
CREATE OR REPLACE FUNCTION public.notify_purchase_campaign_open() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_ids uuid[]; reabriu boolean := false;
BEGIN
  IF NEW.status = 'aberta' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'aberta') THEN
    IF TG_OP = 'UPDATE' THEN reabriu := OLD.status <> 'rascunho'; END IF;
    SELECT array_agg(id) INTO v_ids FROM public.members WHERE organization_id = NEW.organization_id AND status = 'active';
    IF v_ids IS NOT NULL THEN
      PERFORM public.trigger_send_push(v_ids, NEW.organization_id,
        CASE WHEN reabriu THEN 'Adesões reabertas: ' ELSE 'Nova compra coletiva: ' END || NEW.name,
        CASE WHEN reabriu THEN 'Você pode aderir ou mudar a quantidade até ' || to_char(NEW.ends_at, 'DD/MM/YYYY') || '.' ELSE COALESCE(NEW.description, 'Nova campanha aberta para adesão. Confira no app!') END,
        'campaign', '/app/compras', jsonb_build_object('campaign_id', NEW.id));
    END IF;
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.compra_confere_situacao(), public.compra_confere_adesao(), public.compra_confere_orcamento(),
  public.escolher_fornecedor(uuid, text), public.reabrir_compra(uuid), public.avisar_compra(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.escolher_fornecedor(uuid, text), public.reabrir_compra(uuid), public.avisar_compra(uuid) TO authenticated;

-- Arquivos dos orçamentos: pasta com o id da cooperativa, só a equipe dela acessa
INSERT INTO storage.buckets (id, name, public) VALUES ('purchase-quotes', 'purchase-quotes', false) ON CONFLICT (id) DO UPDATE SET public = false;
DROP POLICY IF EXISTS "Equipe usa arquivos de orçamentos" ON storage.objects;
CREATE POLICY "Equipe usa arquivos de orçamentos" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'purchase-quotes' AND public.user_has_org_access(CASE WHEN name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/' THEN split_part(name, '/', 1)::uuid END))
  WITH CHECK (bucket_id = 'purchase-quotes' AND public.user_has_org_access(CASE WHEN name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/' THEN split_part(name, '/', 1)::uuid END));

NOTIFY pgrst, 'reload schema';
