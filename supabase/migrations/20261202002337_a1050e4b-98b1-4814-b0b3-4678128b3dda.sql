CREATE OR REPLACE FUNCTION public.get_my_contract_deliveries()
RETURNS TABLE(id uuid, contract_product_id uuid, product_type text, unit text, linked_quantity numeric, value_per_unit numeric, delivered_at timestamptz, created_at timestamptz, delivery_route_out_id uuid, route_code text, route_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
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
REVOKE ALL ON FUNCTION public.get_my_contract_deliveries() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_contract_deliveries() TO authenticated;