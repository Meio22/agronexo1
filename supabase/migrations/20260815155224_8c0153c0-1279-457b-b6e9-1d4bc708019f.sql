ALTER TABLE public.organization_nfe_configs
  ADD COLUMN IF NOT EXISTS aliquota_ibs_estadual numeric DEFAULT 0.1,
  ADD COLUMN IF NOT EXISTS aliquota_ibs_municipal numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS aliquota_cbs numeric DEFAULT 0.9;