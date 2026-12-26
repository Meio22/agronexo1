ALTER TABLE public.organization_nfe_configs
  ADD COLUMN IF NOT EXISTS proximo_numero_nfe_homologacao integer,
  ADD COLUMN IF NOT EXISTS sequencia_nfe_bloqueada boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sequencia_nfe_motivo text,
  ADD COLUMN IF NOT EXISTS sequencia_nfe_verificada_em timestamptz;

COMMENT ON COLUMN public.organization_nfe_configs.proximo_numero_nfe IS 'Piso local da próxima NF-e no ambiente de produção.';
COMMENT ON COLUMN public.organization_nfe_configs.proximo_numero_nfe_homologacao IS 'Piso local da próxima NF-e no ambiente de homologação.';
COMMENT ON COLUMN public.organization_nfe_configs.sequencia_nfe_bloqueada IS 'Bloqueia emissão quando a sequência efetiva da Notaas diverge da sequência fiscal esperada.';