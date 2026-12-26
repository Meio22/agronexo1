CREATE TABLE public.client_stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  contract_product_id uuid NOT NULL REFERENCES public.contract_products(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('entrada','saida','ajuste')),
  origin text NOT NULL DEFAULT 'manual' CHECK (origin IN ('entrega','cardapio','manual','perda')),
  quantity numeric NOT NULL,
  ref_key text,
  movement_date date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date,
  expires_on date,
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX client_stock_movements_ref_uniq ON public.client_stock_movements(contract_id, contract_product_id, ref_key) WHERE ref_key IS NOT NULL;
CREATE INDEX ON public.client_stock_movements(contract_id, contract_product_id);

CREATE TABLE public.client_stock_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  contract_product_id uuid NOT NULL REFERENCES public.contract_products(id) ON DELETE CASCADE,
  min_quantity numeric NOT NULL DEFAULT 0,
  shelf_life_days integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (contract_id, contract_product_id)
);

CREATE TABLE public.client_menus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  menu_date date NOT NULL,
  meal text NOT NULL DEFAULT 'Almoço',
  people integer NOT NULL DEFAULT 1 CHECK (people > 0),
  status text NOT NULL DEFAULT 'planejado' CHECK (status IN ('planejado','servido')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.client_menus(contract_id, menu_date);

CREATE TABLE public.client_menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_id uuid NOT NULL REFERENCES public.client_menus(id) ON DELETE CASCADE,
  contract_product_id uuid NOT NULL REFERENCES public.contract_products(id) ON DELETE CASCADE,
  qty_per_person numeric NOT NULL CHECK (qty_per_person > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.client_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  link text,
  dedup_key text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX client_notifications_dedup ON public.client_notifications(contract_id, dedup_key) WHERE dedup_key IS NOT NULL;

CREATE TABLE public.client_push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  token text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, token)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_stock_movements, public.client_stock_settings, public.client_menus, public.client_menu_items, public.client_notifications, public.client_push_tokens TO authenticated;
GRANT ALL ON public.client_stock_movements, public.client_stock_settings, public.client_menus, public.client_menu_items, public.client_notifications, public.client_push_tokens TO service_role;

ALTER TABLE public.client_stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_stock_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_push_tokens ENABLE ROW LEVEL SECURITY;

-- movements: client inserts/reads own contract; no update/delete (history)
CREATE POLICY "client reads own stock" ON public.client_stock_movements FOR SELECT TO authenticated
  USING (contract_id = public.get_user_contract(auth.uid()) OR public.user_has_org_access(organization_id));
CREATE POLICY "client adds own stock" ON public.client_stock_movements FOR INSERT TO authenticated
  WITH CHECK (contract_id = public.get_user_contract(auth.uid()));

CREATE POLICY "client manages settings" ON public.client_stock_settings FOR ALL TO authenticated
  USING (contract_id = public.get_user_contract(auth.uid())) WITH CHECK (contract_id = public.get_user_contract(auth.uid()));
CREATE POLICY "org reads settings" ON public.client_stock_settings FOR SELECT TO authenticated
  USING (public.user_has_org_access(organization_id));

CREATE POLICY "client manages menus" ON public.client_menus FOR ALL TO authenticated
  USING (contract_id = public.get_user_contract(auth.uid()) AND status = 'planejado')
  WITH CHECK (contract_id = public.get_user_contract(auth.uid()) AND status = 'planejado');
CREATE POLICY "read menus" ON public.client_menus FOR SELECT TO authenticated
  USING (contract_id = public.get_user_contract(auth.uid()) OR public.user_has_org_access(organization_id));

CREATE POLICY "client manages menu items" ON public.client_menu_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.client_menus m WHERE m.id = menu_id AND m.status='planejado' AND m.contract_id = public.get_user_contract(auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.client_menus m WHERE m.id = menu_id AND m.status='planejado' AND m.contract_id = public.get_user_contract(auth.uid())));
CREATE POLICY "read menu items" ON public.client_menu_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.client_menus m WHERE m.id = menu_id AND (m.contract_id = public.get_user_contract(auth.uid()) OR public.user_has_org_access(m.organization_id))));

CREATE POLICY "client reads notifications" ON public.client_notifications FOR SELECT TO authenticated
  USING (contract_id = public.get_user_contract(auth.uid()));
CREATE POLICY "client marks read" ON public.client_notifications FOR UPDATE TO authenticated
  USING (contract_id = public.get_user_contract(auth.uid())) WITH CHECK (contract_id = public.get_user_contract(auth.uid()));

CREATE POLICY "own push tokens" ON public.client_push_tokens FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND contract_id = public.get_user_contract(auth.uid()));

-- fill organization_id from contract + block negative stock
CREATE OR REPLACE FUNCTION public.client_stock_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE bal numeric; cp_contract uuid;
BEGIN
  SELECT contract_id INTO cp_contract FROM contract_products WHERE id = NEW.contract_product_id;
  IF cp_contract IS DISTINCT FROM NEW.contract_id THEN RAISE EXCEPTION 'Produto não pertence ao contrato'; END IF;
  SELECT organization_id INTO NEW.organization_id FROM contracts WHERE id = NEW.contract_id;
  IF NEW.kind IN ('entrada','saida') AND NEW.quantity <= 0 THEN RAISE EXCEPTION 'Quantidade deve ser maior que zero'; END IF;
  SELECT COALESCE(SUM(CASE WHEN kind='saida' THEN -quantity ELSE quantity END),0) INTO bal
    FROM client_stock_movements WHERE contract_id = NEW.contract_id AND contract_product_id = NEW.contract_product_id;
  IF bal + (CASE WHEN NEW.kind='saida' THEN -NEW.quantity ELSE NEW.quantity END) < 0 THEN
    RAISE EXCEPTION 'Estoque insuficiente (saldo atual: %)', bal;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER client_stock_guard BEFORE INSERT ON public.client_stock_movements FOR EACH ROW EXECUTE FUNCTION public.client_stock_guard();

CREATE OR REPLACE FUNCTION public.client_fill_org() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT organization_id INTO NEW.organization_id FROM contracts WHERE id = NEW.contract_id;
  RETURN NEW;
END $$;
CREATE TRIGGER client_settings_org BEFORE INSERT ON public.client_stock_settings FOR EACH ROW EXECUTE FUNCTION public.client_fill_org();
CREATE TRIGGER client_menus_org BEFORE INSERT ON public.client_menus FOR EACH ROW EXECUTE FUNCTION public.client_fill_org();
CREATE TRIGGER client_settings_upd BEFORE UPDATE ON public.client_stock_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER client_menus_upd BEFORE UPDATE ON public.client_menus FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- serve a menu: writes stock exits atomically (guard trigger blocks shortage)
CREATE OR REPLACE FUNCTION public.serve_client_menu(_menu_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
REVOKE ALL ON FUNCTION public.serve_client_menu(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.serve_client_menu(uuid) TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.client_notifications;