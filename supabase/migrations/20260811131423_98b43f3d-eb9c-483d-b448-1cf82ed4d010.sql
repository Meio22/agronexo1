-- 1. Pedidos de entrega do cliente
CREATE TABLE public.client_delivery_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  requested_by uuid,
  delivery_point_id uuid,
  requested_date date NOT NULL,
  status text NOT NULL DEFAULT 'requested',
  notes text,
  review_notes text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  delivery_route_out_id uuid REFERENCES public.delivery_routes_out(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.client_delivery_request_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.client_delivery_requests(id) ON DELETE CASCADE,
  contract_product_id uuid REFERENCES public.contract_products(id) ON DELETE SET NULL,
  product_type text NOT NULL,
  quantity numeric NOT NULL,
  unit text NOT NULL DEFAULT 'kg',
  value_per_unit numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_cdr_contract ON public.client_delivery_requests(contract_id);
CREATE INDEX idx_cdr_org ON public.client_delivery_requests(organization_id);
CREATE INDEX idx_cdr_status ON public.client_delivery_requests(status);
CREATE INDEX idx_cdri_request ON public.client_delivery_request_items(request_id);

-- 2. Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_delivery_requests TO authenticated;
GRANT ALL ON public.client_delivery_requests TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_delivery_request_items TO authenticated;
GRANT ALL ON public.client_delivery_request_items TO service_role;

-- 3. RLS
ALTER TABLE public.client_delivery_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_delivery_request_items ENABLE ROW LEVEL SECURITY;

-- 4. Policies: pedidos
CREATE POLICY "Org users manage client requests"
ON public.client_delivery_requests FOR ALL TO authenticated
USING (public.user_has_org_access(organization_id))
WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "External users view own contract requests"
ON public.client_delivery_requests FOR SELECT TO authenticated
USING (contract_id = public.get_user_contract(auth.uid()));

CREATE POLICY "External users create own contract requests"
ON public.client_delivery_requests FOR INSERT TO authenticated
WITH CHECK (
  contract_id = public.get_user_contract(auth.uid())
  AND requested_by = auth.uid()
  AND status = 'requested'
);

CREATE POLICY "External users update pending requests"
ON public.client_delivery_requests FOR UPDATE TO authenticated
USING (contract_id = public.get_user_contract(auth.uid()) AND status = 'requested')
WITH CHECK (contract_id = public.get_user_contract(auth.uid()) AND status IN ('requested','cancelled'));

-- 5. Policies: itens
CREATE POLICY "Org users manage client request items"
ON public.client_delivery_request_items FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.client_delivery_requests r
  WHERE r.id = request_id AND public.user_has_org_access(r.organization_id)
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.client_delivery_requests r
  WHERE r.id = request_id AND public.user_has_org_access(r.organization_id)
));

CREATE POLICY "External users view own request items"
ON public.client_delivery_request_items FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.client_delivery_requests r
  WHERE r.id = request_id AND r.contract_id = public.get_user_contract(auth.uid())
));

CREATE POLICY "External users create own request items"
ON public.client_delivery_request_items FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.client_delivery_requests r
  WHERE r.id = request_id
    AND r.contract_id = public.get_user_contract(auth.uid())
    AND r.status = 'requested'
));

CREATE POLICY "External users delete own pending request items"
ON public.client_delivery_request_items FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.client_delivery_requests r
  WHERE r.id = request_id
    AND r.contract_id = public.get_user_contract(auth.uid())
    AND r.status = 'requested'
));

-- 6. updated_at
CREATE TRIGGER update_client_delivery_requests_updated_at
BEFORE UPDATE ON public.client_delivery_requests
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 7. Limite de 2 usuários externos ativos por contrato
CREATE OR REPLACE FUNCTION public.enforce_external_users_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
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

CREATE TRIGGER trg_enforce_external_users_limit
BEFORE INSERT OR UPDATE ON public.external_users
FOR EACH ROW EXECUTE FUNCTION public.enforce_external_users_limit();