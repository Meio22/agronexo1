ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS codigo text,
  ADD COLUMN IF NOT EXISTS ncm text,
  ADD COLUMN IF NOT EXISTS cest text,
  ADD COLUMN IF NOT EXISTS cfop_padrao text,
  ADD COLUMN IF NOT EXISTS origem text DEFAULT '0',
  ADD COLUMN IF NOT EXISTS cst_padrao text,
  ADD COLUMN IF NOT EXISTS csosn_padrao text;