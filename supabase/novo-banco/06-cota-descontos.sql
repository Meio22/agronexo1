-- Etapa 6 (Cota e descontos): rode depois de 05-compras.sql. Pode rodar mais de uma vez.

-- Taxa da cooperativa e cota padrão: um só lugar
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS cooperative_fee_percentage numeric(5,2) DEFAULT 5 NOT NULL,
  ADD COLUMN IF NOT EXISTS member_quota_value numeric(14,2),
  ADD COLUMN IF NOT EXISTS member_quota_installments integer DEFAULT 1 NOT NULL;
-- Quanto de cada dívida já foi abatido em repasses
ALTER TABLE public.cooperative_quota_payments ADD COLUMN IF NOT EXISTS discounted_amount numeric(14,2) DEFAULT 0 NOT NULL;
ALTER TABLE public.purchase_campaign_adhesions ADD COLUMN IF NOT EXISTS discounted_amount numeric(14,2) DEFAULT 0 NOT NULL;
ALTER TABLE public.member_payments
  ADD COLUMN IF NOT EXISTS discount_total numeric(14,2) DEFAULT 0 NOT NULL,
  ADD COLUMN IF NOT EXISTS paid_value numeric GENERATED ALWAYS AS (final_value - discount_total) STORED;

CREATE TABLE IF NOT EXISTS public.member_payment_discounts (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  member_id uuid NOT NULL REFERENCES public.members(id),
  member_payment_id uuid NOT NULL REFERENCES public.member_payments(id),
  quota_payment_id uuid REFERENCES public.cooperative_quota_payments(id) ON DELETE SET NULL,
  adhesion_id uuid REFERENCES public.purchase_campaign_adhesions(id) ON DELETE SET NULL,
  description text NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  created_at timestamptz DEFAULT now() NOT NULL,
  created_by uuid DEFAULT auth.uid(),
  undone_at timestamptz,
  undone_by uuid,
  -- Dívida com desconto ativo não pode ser apagada; se já foi desfeito, o histórico fica
  CHECK (undone_at IS NOT NULL OR num_nonnulls(quota_payment_id, adhesion_id) = 1)
);
-- A mesma dívida só pode ser descontada uma vez em cada repasse; e cada entrega só é paga uma vez
CREATE UNIQUE INDEX IF NOT EXISTS member_payment_discounts_cota_uma_vez ON public.member_payment_discounts (member_payment_id, quota_payment_id) WHERE undone_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS member_payment_discounts_compra_uma_vez ON public.member_payment_discounts (member_payment_id, adhesion_id) WHERE undone_at IS NULL;
CREATE INDEX IF NOT EXISTS member_payment_discounts_cota_idx ON public.member_payment_discounts (quota_payment_id);
CREATE INDEX IF NOT EXISTS member_payment_discounts_compra_idx ON public.member_payment_discounts (adhesion_id);
CREATE INDEX IF NOT EXISTS member_payment_discounts_org_idx ON public.member_payment_discounts (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS member_payment_discounts_member_idx ON public.member_payment_discounts (member_id);
CREATE UNIQUE INDEX IF NOT EXISTS member_payments_entrega_uma_vez ON public.member_payments (route_id, production_id);
CREATE UNIQUE INDEX IF NOT EXISTS cooperative_participation_um_por_cooperado ON public.cooperative_participation (member_id);
CREATE INDEX IF NOT EXISTS cooperative_quota_payments_participacao_idx ON public.cooperative_quota_payments (cooperative_participation_id);
CREATE INDEX IF NOT EXISTS cooperative_quota_payments_entrada_idx ON public.cooperative_quota_payments (cash_inflow_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'organizations_regras_financeiras_check') THEN
    ALTER TABLE public.organizations ADD CONSTRAINT organizations_regras_financeiras_check
      CHECK (cooperative_fee_percentage BETWEEN 0 AND 100 AND coalesce(member_quota_value, 1) > 0 AND member_quota_installments BETWEEN 1 AND 240);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cooperative_quota_payments_desconto_check') THEN
    ALTER TABLE public.cooperative_quota_payments ADD CONSTRAINT cooperative_quota_payments_desconto_check CHECK (discounted_amount BETWEEN 0 AND amount);
    ALTER TABLE public.purchase_campaign_adhesions ADD CONSTRAINT purchase_campaign_adhesions_desconto_check CHECK (discounted_amount BETWEEN 0 AND coalesce(amount_due, 0));
    ALTER TABLE public.member_payments ADD CONSTRAINT member_payments_desconto_check CHECK (discount_total >= 0 AND discount_total <= final_value);
  END IF;
END $$;
ALTER TABLE public.purchase_campaign_adhesions DROP CONSTRAINT IF EXISTS purchase_campaign_adhesions_payment_check;
ALTER TABLE public.purchase_campaign_adhesions ADD CONSTRAINT purchase_campaign_adhesions_payment_check CHECK (payment_status IN ('pendente','pago','descontar','descontado'));

ALTER TABLE public.member_payment_discounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Cooperativa vê descontos" ON public.member_payment_discounts;
CREATE POLICY "Cooperativa vê descontos" ON public.member_payment_discounts FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));

-- Repasses, descontos e parcelas só mudam pelas funções abaixo
REVOKE ALL ON public.member_payment_discounts, public.member_payments, public.cooperative_quota_payments FROM anon, authenticated;
GRANT SELECT ON public.member_payment_discounts, public.member_payments, public.cooperative_quota_payments TO authenticated;
GRANT UPDATE (status, due_date, notes, payment_proof_file_path) ON public.cooperative_quota_payments TO authenticated;
GRANT ALL ON public.member_payment_discounts TO service_role;

-- Cria as parcelas da cota e as refaz quando o acordo muda. O que já foi pago ou descontado fica como está.
CREATE OR REPLACE FUNCTION public.cota_monta_parcelas() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE fixo numeric; feitas integer; ultima integer; centavos bigint; n integer; inicio date;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.members WHERE id = NEW.member_id AND organization_id = NEW.organization_id) THEN RAISE EXCEPTION 'O cooperado não é desta cooperativa.'; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.member_id <> OLD.member_id THEN RAISE EXCEPTION 'A cota não pode mudar de cooperado.'; END IF;
    IF (NEW.quota_value, NEW.total_installments, NEW.payment_start_date) IS NOT DISTINCT FROM (OLD.quota_value, OLD.total_installments, OLD.payment_start_date) THEN RETURN NEW; END IF;
  END IF;
  IF NEW.quota_value < 0 OR NEW.quota_value <> round(NEW.quota_value, 2) THEN RAISE EXCEPTION 'Confira o valor da cota.'; END IF;
  IF coalesce(NEW.total_installments, 1) NOT BETWEEN 1 AND 240 THEN RAISE EXCEPTION 'O número de parcelas deve ficar entre 1 e 240.'; END IF;

  PERFORM 1 FROM public.cooperative_quota_payments WHERE cooperative_participation_id = NEW.id FOR UPDATE;
  DELETE FROM public.cooperative_quota_payments WHERE cooperative_participation_id = NEW.id AND status <> 'paid' AND discounted_amount = 0;
  SELECT coalesce(sum(amount), 0), count(DISTINCT installment_number), coalesce(max(installment_number), 0) INTO fixo, feitas, ultima
    FROM public.cooperative_quota_payments WHERE cooperative_participation_id = NEW.id;
  centavos := round((coalesce(NEW.quota_value, 0) - fixo) * 100);
  IF centavos < 0 THEN RAISE EXCEPTION 'A cota não pode ficar abaixo de R$ %, que já foram quitados ou estão em desconto.', translate(to_char(fixo, 'FM999,999,990.00'), ',.', '.,'); END IF;
  IF centavos = 0 THEN RETURN NEW; END IF;
  n := greatest(coalesce(NEW.total_installments, 1) - feitas, 1);
  inicio := coalesce(NEW.payment_start_date, (now() AT TIME ZONE 'America/Sao_Paulo')::date);
  IF n > centavos THEN RAISE EXCEPTION 'O valor é pequeno demais para tantas parcelas.'; END IF;
  INSERT INTO public.cooperative_quota_payments (cooperative_participation_id, organization_id, installment_number, amount, due_date)
  SELECT NEW.id, NEW.organization_id, ultima + i, round((centavos / n + CASE WHEN i <= centavos % n THEN 1 ELSE 0 END)::numeric / 100, 2), (inicio + make_interval(months => ultima + i - 1))::date
    FROM generate_series(1, n) i;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS cota_monta_parcelas ON public.cooperative_participation;
CREATE TRIGGER cota_monta_parcelas AFTER INSERT OR UPDATE ON public.cooperative_participation FOR EACH ROW EXECUTE FUNCTION public.cota_monta_parcelas();

-- Pela tela só dá para marcar ou desmarcar "descontar"; quitar e desfazer são das funções
CREATE OR REPLACE FUNCTION public.cota_confere_situacao() RETURNS trigger
LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF current_user = 'authenticated' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'paid' THEN RAISE EXCEPTION 'Esta parcela já foi quitada. Use Desfazer.'; END IF;
    IF NEW.status NOT IN ('pending','descontar') THEN RAISE EXCEPTION 'Use Registrar pagamento para quitar a parcela.'; END IF;
    IF NEW.status = 'pending' AND OLD.discounted_amount > 0 THEN RAISE EXCEPTION 'Parte desta parcela já foi descontada. Desfaça o desconto primeiro.'; END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS cota_confere_situacao ON public.cooperative_quota_payments;
CREATE TRIGGER cota_confere_situacao BEFORE UPDATE ON public.cooperative_quota_payments FOR EACH ROW EXECUTE FUNCTION public.cota_confere_situacao();

CREATE OR REPLACE FUNCTION public.compra_confere_desconto() RETURNS trigger
LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF current_user IN ('authenticated','service_role') AND NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
    IF OLD.payment_status = 'descontado' THEN RAISE EXCEPTION 'Este valor já foi descontado no repasse. Desfaça o desconto primeiro.'; END IF;
    IF NEW.payment_status = 'descontado' THEN RAISE EXCEPTION 'O desconto acontece ao confirmar o pagamento da entrega.'; END IF;
    IF NEW.payment_status = 'pendente' AND OLD.discounted_amount > 0 THEN RAISE EXCEPTION 'Parte deste valor já foi descontada. Desfaça o desconto primeiro.'; END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS compra_confere_desconto ON public.purchase_campaign_adhesions;
CREATE TRIGGER compra_confere_desconto BEFORE UPDATE ON public.purchase_campaign_adhesions FOR EACH ROW EXECUTE FUNCTION public.compra_confere_desconto();

-- Usa uma entrada do caixa para quitar a cota, da parcela mais antiga para a mais nova. Pagamento menor divide a parcela.
CREATE OR REPLACE FUNCTION public.cota_quitar_com_entrada(_inflow_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE e public.cash_inflows; p public.cooperative_participation; q public.cooperative_quota_payments; resta numeric; saldo numeric; padrao public.organizations;
BEGIN
  SELECT * INTO e FROM public.cash_inflows WHERE id = _inflow_id FOR UPDATE;
  IF NOT FOUND OR NOT public.user_has_org_access(e.organization_id) THEN RAISE EXCEPTION 'Receita não encontrada.'; END IF;
  IF EXISTS (SELECT 1 FROM public.cooperative_quota_payments WHERE cash_inflow_id = e.id) THEN RAISE EXCEPTION 'Esta receita já quitou parcelas da cota.'; END IF;
  IF e.amount <= 0 OR e.amount <> round(e.amount, 2) THEN RAISE EXCEPTION 'Confira o valor recebido.'; END IF;
  -- Trava o cooperado: dois registros ao mesmo tempo não quitam a mesma parcela
  PERFORM 1 FROM public.members WHERE id = e.member_id AND organization_id = e.organization_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Informe o cooperado que pagou a cota.'; END IF;
  SELECT * INTO p FROM public.cooperative_participation WHERE member_id = e.member_id;
  IF NOT FOUND THEN
    SELECT * INTO padrao FROM public.organizations WHERE id = e.organization_id;
    INSERT INTO public.cooperative_participation (member_id, organization_id, quota_value, total_installments, payment_start_date)
      VALUES (e.member_id, e.organization_id, coalesce(padrao.member_quota_value, e.amount), CASE WHEN padrao.member_quota_value IS NULL THEN 1 ELSE padrao.member_quota_installments END, e.receipt_date) RETURNING * INTO p;
  END IF;
  resta := e.amount;
  SELECT coalesce(sum(amount - discounted_amount), 0) INTO saldo FROM public.cooperative_quota_payments WHERE cooperative_participation_id = p.id AND status <> 'paid';
  IF resta > saldo THEN RAISE EXCEPTION 'O valor é maior que o saldo da cota (R$ %).', translate(to_char(saldo, 'FM999,999,990.00'), ',.', '.,'); END IF;
  FOR q IN SELECT * FROM public.cooperative_quota_payments WHERE cooperative_participation_id = p.id AND status <> 'paid' ORDER BY due_date, installment_number, created_at, id FOR UPDATE LOOP
    EXIT WHEN resta <= 0;
    saldo := q.amount - q.discounted_amount;
    IF resta < saldo THEN
      INSERT INTO public.cooperative_quota_payments (cooperative_participation_id, organization_id, installment_number, amount, due_date, notes)
        VALUES (p.id, q.organization_id, q.installment_number, saldo - resta, q.due_date, 'Restante da parcela ' || q.installment_number);
      saldo := resta;
    END IF;
    UPDATE public.cooperative_quota_payments SET amount = q.discounted_amount + saldo, status = 'paid', payment_date = e.receipt_date, payment_method = e.payment_method, cash_inflow_id = e.id WHERE id = q.id;
    resta := resta - saldo;
  END LOOP;
END $$;

-- Registra o pagamento da cota e lança a receita no caixa
CREATE OR REPLACE FUNCTION public.receber_cota(_member_id uuid, _valor numeric, _data date, _metodo text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE m public.members; entrada uuid;
BEGIN
  SELECT * INTO m FROM public.members WHERE id = _member_id FOR UPDATE;
  IF NOT FOUND OR NOT public.user_has_org_access(m.organization_id) THEN RAISE EXCEPTION 'Cooperado não encontrado.'; END IF;
  IF coalesce(_valor, 0) <= 0 THEN RAISE EXCEPTION 'Informe o valor recebido.'; END IF;
  IF _data IS NULL OR _data > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN RAISE EXCEPTION 'Confira a data do pagamento.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.cooperative_participation WHERE member_id = m.id) THEN RAISE EXCEPTION 'Defina a cota deste cooperado antes de registrar o pagamento.'; END IF;
  INSERT INTO public.cash_inflows (organization_id, member_id, amount, receipt_date, origin, description, payment_method, revenue_type_id)
    VALUES (m.organization_id, m.id, _valor, _data, m.name, 'Cota-parte de ' || m.name, coalesce(nullif(btrim(_metodo), ''), 'pix'),
      (SELECT id FROM public.revenue_types WHERE name ILIKE '%cota%' AND is_active AND (organization_id IS NULL OR organization_id = m.organization_id) ORDER BY organization_id NULLS LAST LIMIT 1)) RETURNING id INTO entrada;
  PERFORM public.cota_quitar_com_entrada(entrada);
  RETURN entrada;
END $$;

-- Tirar a receita do caixa reabre as parcelas que ela quitou
CREATE OR REPLACE FUNCTION public.cota_acompanha_entrada() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE public.cooperative_quota_payments SET status = CASE WHEN discounted_amount > 0 THEN 'descontar' ELSE 'pending' END, payment_date = NULL, payment_method = NULL, payment_proof_file_path = NULL, cash_inflow_id = NULL WHERE cash_inflow_id = OLD.id;
    RETURN OLD;
  END IF;
  IF (NEW.amount, NEW.member_id, NEW.organization_id) IS DISTINCT FROM (OLD.amount, OLD.member_id, OLD.organization_id) AND EXISTS (SELECT 1 FROM public.cooperative_quota_payments WHERE cash_inflow_id = OLD.id) THEN
    RAISE EXCEPTION 'Esta receita quitou parcelas da cota. Para mudar o valor ou o cooperado, exclua e lance de novo.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS cota_acompanha_entrada ON public.cash_inflows;
CREATE TRIGGER cota_acompanha_entrada BEFORE UPDATE OR DELETE ON public.cash_inflows FOR EACH ROW EXECUTE FUNCTION public.cota_acompanha_entrada();

CREATE OR REPLACE FUNCTION public.desfazer_cota(_quota_payment_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE q public.cooperative_quota_payments;
BEGIN
  SELECT * INTO q FROM public.cooperative_quota_payments WHERE id = _quota_payment_id FOR UPDATE;
  IF NOT FOUND OR NOT public.user_has_org_access(q.organization_id) THEN RAISE EXCEPTION 'Parcela não encontrada.'; END IF;
  IF q.status <> 'paid' THEN RAISE EXCEPTION 'Esta parcela está em aberto.'; END IF;
  IF q.payment_method = 'repasse' THEN RAISE EXCEPTION 'Esta parcela foi descontada no repasse. Desfaça o desconto.'; END IF;
  IF q.cash_inflow_id IS NOT NULL THEN
    DELETE FROM public.cash_inflows WHERE id = q.cash_inflow_id;
  ELSE
    UPDATE public.cooperative_quota_payments SET status = CASE WHEN discounted_amount > 0 THEN 'descontar' ELSE 'pending' END, payment_date = NULL, payment_method = NULL, payment_proof_file_path = NULL WHERE id = q.id;
  END IF;
END $$;

-- Confirma o pagamento de uma entrega. _descontos: [{"tipo":"cota"|"compra","id":uuid,"valor":numero}]
CREATE OR REPLACE FUNCTION public.confirmar_repasse(_route_id uuid, _production_id uuid, _preco numeric, _logistica numeric, _descontos jsonb DEFAULT '[]', _comprovante text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r public.delivery_routes; prod public.member_production; m public.members; taxa numeric; quantidade numeric; hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  base numeric; frete numeric; margem numeric; final numeric; total numeric := 0; pagamento uuid; d record; saldo numeric; texto text;
BEGIN
  SELECT * INTO r FROM public.delivery_routes WHERE id = _route_id;
  IF NOT FOUND OR NOT public.user_has_org_access(r.organization_id) THEN RAISE EXCEPTION 'Rota não encontrada.'; END IF;
  IF r.status <> 'completed' THEN RAISE EXCEPTION 'Conclua a rota antes de pagar.'; END IF;
  SELECT * INTO prod FROM public.member_production WHERE id = _production_id AND organization_id = r.organization_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produção não encontrada.'; END IF;
  -- Trava o cooperado: dois repasses ao mesmo tempo não descontam a mesma dívida
  SELECT * INTO m FROM public.members WHERE id = prod.member_id AND organization_id = r.organization_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cooperado não encontrado.'; END IF;
  SELECT sum(coalesce(rp.validated_quantity, prod.quantity)) INTO quantidade FROM public.route_productions rp WHERE rp.route_id = r.id AND rp.production_id = prod.id;
  IF quantidade IS NULL THEN RAISE EXCEPTION 'Esta produção não está na rota.'; END IF;
  IF EXISTS (SELECT 1 FROM public.member_payments WHERE route_id = r.id AND production_id = prod.id) THEN RAISE EXCEPTION 'Esta entrega já foi paga.'; END IF;
  IF coalesce(_preco, 0) <= 0 THEN RAISE EXCEPTION 'O produto está sem preço na venda.'; END IF;
  IF coalesce(_logistica, -1) NOT BETWEEN 0 AND 100 THEN RAISE EXCEPTION 'Confira o custo logístico.'; END IF;

  SELECT cooperative_fee_percentage INTO taxa FROM public.organizations WHERE id = r.organization_id;
  base := round(quantidade * _preco, 2); frete := round(base * _logistica / 100, 2); margem := round(base * taxa / 100, 2); final := base - frete - margem;
  IF final <= 0 THEN RAISE EXCEPTION 'Não há valor a pagar nesta entrega.'; END IF;
  INSERT INTO public.member_payments (organization_id, route_id, production_id, member_id, predicted_payment_date, confirmed_payment_date, base_value, logistics_cost, cooperative_margin, final_value, unit_price, logistics_percentage, cooperative_margin_percentage, payment_proof_file_path, status)
    VALUES (r.organization_id, r.id, prod.id, m.id, hoje, hoje, base, frete, margem, final, _preco, _logistica, taxa, _comprovante, 'confirmed') RETURNING id INTO pagamento;

  FOR d IN SELECT x.tipo, x.id, x.valor FROM jsonb_to_recordset(coalesce(_descontos, '[]')) AS x(tipo text, id uuid, valor numeric) LOOP
    IF coalesce(d.valor, 0) <= 0 OR d.valor <> round(d.valor, 2) THEN RAISE EXCEPTION 'Confira o valor dos descontos.'; END IF;
    saldo := NULL;
    IF d.tipo = 'cota' THEN
      SELECT q.amount - q.discounted_amount, 'Cota-parte, parcela ' || q.installment_number INTO saldo, texto
        FROM public.cooperative_quota_payments q JOIN public.cooperative_participation p ON p.id = q.cooperative_participation_id WHERE q.id = d.id AND p.member_id = m.id AND q.status <> 'paid' FOR UPDATE OF q;
    ELSIF d.tipo = 'compra' THEN
      SELECT a.amount_due - a.discounted_amount, 'Compra coletiva: ' || c.name INTO saldo, texto
        FROM public.purchase_campaign_adhesions a JOIN public.purchase_campaigns c ON c.id = a.campaign_id WHERE a.id = d.id AND a.member_id = m.id AND a.organization_id = r.organization_id AND c.status = 'fechada' AND a.payment_status IN ('pendente','descontar') FOR UPDATE OF a;
    END IF;
    IF saldo IS NULL THEN RAISE EXCEPTION 'Um dos descontos já foi quitado. Atualize a página e confira.'; END IF;
    IF d.valor > saldo THEN RAISE EXCEPTION '%: o desconto é maior que o saldo de R$ %.', texto, translate(to_char(saldo, 'FM999,999,990.00'), ',.', '.,'); END IF;
    total := total + d.valor;
    INSERT INTO public.member_payment_discounts (organization_id, member_id, member_payment_id, quota_payment_id, adhesion_id, description, amount)
      VALUES (r.organization_id, m.id, pagamento, CASE WHEN d.tipo = 'cota' THEN d.id END, CASE WHEN d.tipo = 'compra' THEN d.id END, texto, d.valor);
    IF d.tipo = 'cota' THEN
      UPDATE public.cooperative_quota_payments SET discounted_amount = discounted_amount + d.valor, status = CASE WHEN d.valor = saldo THEN 'paid' ELSE 'descontar' END,
        payment_date = CASE WHEN d.valor = saldo THEN hoje END, payment_method = CASE WHEN d.valor = saldo THEN 'repasse' END WHERE id = d.id;
    ELSE
      UPDATE public.purchase_campaign_adhesions SET discounted_amount = discounted_amount + d.valor, payment_status = CASE WHEN d.valor = saldo THEN 'descontado' ELSE 'descontar' END WHERE id = d.id;
    END IF;
  END LOOP;
  IF total > final THEN RAISE EXCEPTION 'Os descontos passam do valor da entrega.'; END IF;
  UPDATE public.member_payments SET discount_total = total WHERE id = pagamento;

  -- No caixa sai só o que foi pago de verdade
  IF final > total THEN
    INSERT INTO public.cash_outflows (organization_id, member_id, payment_date, amount, destination, beneficiary, payment_method, description, payment_file_path)
      VALUES (r.organization_id, m.id, hoje, final - total, 'pagamento_membro', m.name, 'transfer',
        'Pagamento ao membro ' || m.name || ' - ' || prod.product_type || ' (' || replace(trim_scale(quantidade)::text, '.', ',') || ' ' || prod.unit || ')'
          || CASE WHEN total > 0 THEN '. Já descontados R$ ' || translate(to_char(total, 'FM999,999,990.00'), ',.', '.,') ELSE '' END, _comprovante);
  END IF;
  RETURN pagamento;
END $$;

-- Desfaz um desconto: a dívida reabre e o valor volta para o cooperado como uma nova saída do caixa
CREATE OR REPLACE FUNCTION public.desfazer_desconto(_discount_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE d public.member_payment_discounts; m public.members; situacao text; metodo text;
BEGIN
  SELECT * INTO d FROM public.member_payment_discounts WHERE id = _discount_id;
  IF NOT FOUND OR NOT public.user_has_org_access(d.organization_id) THEN RAISE EXCEPTION 'Desconto não encontrado.'; END IF;
  SELECT * INTO m FROM public.members WHERE id = d.member_id FOR UPDATE;
  SELECT * INTO d FROM public.member_payment_discounts WHERE id = _discount_id FOR UPDATE;
  IF d.undone_at IS NOT NULL THEN RAISE EXCEPTION 'Este desconto já foi desfeito.'; END IF;
  IF d.quota_payment_id IS NOT NULL THEN
    SELECT status, payment_method INTO situacao, metodo FROM public.cooperative_quota_payments WHERE id = d.quota_payment_id FOR UPDATE;
    IF situacao = 'paid' AND metodo IS DISTINCT FROM 'repasse' THEN RAISE EXCEPTION 'O restante desta parcela foi pago direto. Desfaça o pagamento primeiro.'; END IF;
    UPDATE public.cooperative_quota_payments SET discounted_amount = discounted_amount - d.amount, status = CASE WHEN discounted_amount > d.amount THEN 'descontar' ELSE 'pending' END, payment_date = NULL, payment_method = NULL WHERE id = d.quota_payment_id;
  ELSE
    SELECT payment_status INTO situacao FROM public.purchase_campaign_adhesions WHERE id = d.adhesion_id FOR UPDATE;
    IF situacao = 'pago' THEN RAISE EXCEPTION 'O restante desta compra foi pago direto. Volte para Descontar no repasse primeiro.'; END IF;
    UPDATE public.purchase_campaign_adhesions SET discounted_amount = discounted_amount - d.amount, payment_status = CASE WHEN discounted_amount > d.amount THEN 'descontar' ELSE 'pendente' END WHERE id = d.adhesion_id;
  END IF;
  UPDATE public.member_payment_discounts SET undone_at = now(), undone_by = auth.uid() WHERE id = d.id;
  UPDATE public.member_payments SET discount_total = discount_total - d.amount WHERE id = d.member_payment_id;
  INSERT INTO public.cash_outflows (organization_id, member_id, payment_date, amount, destination, beneficiary, payment_method, description)
    VALUES (d.organization_id, d.member_id, (now() AT TIME ZONE 'America/Sao_Paulo')::date, d.amount, 'pagamento_membro', m.name, 'transfer', 'Devolução de desconto a ' || m.name || ' - ' || d.description);
END $$;

REVOKE ALL ON FUNCTION public.cota_monta_parcelas(), public.cota_confere_situacao(), public.compra_confere_desconto(), public.cota_acompanha_entrada(), public.cota_quitar_com_entrada(uuid), public.receber_cota(uuid, numeric, date, text),
  public.desfazer_cota(uuid), public.confirmar_repasse(uuid, uuid, numeric, numeric, jsonb, text), public.desfazer_desconto(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cota_quitar_com_entrada(uuid), public.receber_cota(uuid, numeric, date, text), public.desfazer_cota(uuid), public.confirmar_repasse(uuid, uuid, numeric, numeric, jsonb, text), public.desfazer_desconto(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
