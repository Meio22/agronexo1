ALTER TABLE public.production_contract_links
  ALTER COLUMN production_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS stock_item_id uuid REFERENCES public.stock_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delivery_route_out_id uuid REFERENCES public.delivery_routes_out(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delivered_at date,
  ADD COLUMN IF NOT EXISTS source_member_name text;

ALTER TABLE public.production_contract_links
  DROP CONSTRAINT IF EXISTS production_contract_links_origin_check;

ALTER TABLE public.production_contract_links
  ADD CONSTRAINT production_contract_links_origin_check
  CHECK (production_id IS NOT NULL OR stock_item_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_pcl_delivery_route_out ON public.production_contract_links(delivery_route_out_id);
CREATE INDEX IF NOT EXISTS idx_pcl_stock_item ON public.production_contract_links(stock_item_id);