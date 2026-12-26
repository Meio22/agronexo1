
ALTER TABLE public.delivery_routes 
  ADD COLUMN IF NOT EXISTS origin_center_id uuid REFERENCES public.distribution_centers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS destination_center_id uuid REFERENCES public.distribution_centers(id) ON DELETE SET NULL;

ALTER TABLE public.delivery_routes_out
  ADD COLUMN IF NOT EXISTS origin_center_id uuid REFERENCES public.distribution_centers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS destination_center_id uuid REFERENCES public.distribution_centers(id) ON DELETE SET NULL;
