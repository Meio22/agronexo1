ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS cst_ibscbs text,
  ADD COLUMN IF NOT EXISTS cclasstrib text;

ALTER TABLE public.organization_nfe_configs
  ADD COLUMN IF NOT EXISTS cst_ibscbs_padrao text DEFAULT '000',
  ADD COLUMN IF NOT EXISTS cclasstrib_padrao text DEFAULT '000001';