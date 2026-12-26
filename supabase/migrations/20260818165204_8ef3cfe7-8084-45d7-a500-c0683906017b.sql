ALTER TABLE public.organization_nfe_configs
  ADD COLUMN IF NOT EXISTS sequencia_nfe_numero_observado integer,
  ADD COLUMN IF NOT EXISTS sequencia_nfe_serie_observada text,
  ADD COLUMN IF NOT EXISTS sequencia_nfe_chave_conflitante text,
  ADD COLUMN IF NOT EXISTS sequencia_nfe_observada_em timestamptz,
  ADD COLUMN IF NOT EXISTS sequencia_nfce_bloqueada boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sequencia_nfce_motivo text,
  ADD COLUMN IF NOT EXISTS sequencia_nfce_numero_observado integer,
  ADD COLUMN IF NOT EXISTS sequencia_nfce_serie_observada text,
  ADD COLUMN IF NOT EXISTS sequencia_nfce_chave_conflitante text,
  ADD COLUMN IF NOT EXISTS sequencia_nfce_observada_em timestamptz;