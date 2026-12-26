REVOKE ALL ON FUNCTION public.client_fill_org() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.client_stock_guard() FROM PUBLIC, anon, authenticated;
CREATE INDEX IF NOT EXISTS client_menu_items_menu_idx ON public.client_menu_items(menu_id);
CREATE INDEX IF NOT EXISTS client_menu_items_cp_idx ON public.client_menu_items(contract_product_id);
CREATE INDEX IF NOT EXISTS client_push_tokens_contract_idx ON public.client_push_tokens(contract_id);