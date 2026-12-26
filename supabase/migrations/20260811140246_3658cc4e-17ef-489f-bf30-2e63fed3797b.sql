CREATE POLICY "External users can view their contract"
ON public.contracts FOR SELECT TO authenticated
USING (id = public.get_user_contract(auth.uid()));

CREATE POLICY "External users can view their contract products"
ON public.contract_products FOR SELECT TO authenticated
USING (contract_id = public.get_user_contract(auth.uid()));

CREATE POLICY "External users can view org delivery points"
ON public.delivery_points FOR SELECT TO authenticated
USING (organization_id = (
  SELECT c.organization_id FROM public.contracts c
  WHERE c.id = public.get_user_contract(auth.uid())
));

CREATE POLICY "External users can view org stock items"
ON public.stock_items FOR SELECT TO authenticated
USING (organization_id = (
  SELECT c.organization_id FROM public.contracts c
  WHERE c.id = public.get_user_contract(auth.uid())
));