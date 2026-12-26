ALTER TABLE public.organization_nfe_configs
  ADD COLUMN IF NOT EXISTS ambiente_provedor text,
  ADD COLUMN IF NOT EXISTS ambiente_provedor_verificado_em timestamptz,
  ADD COLUMN IF NOT EXISTS sequencia_nfe_desbloqueada_por uuid,
  ADD COLUMN IF NOT EXISTS sequencia_nfe_desbloqueada_em timestamptz,
  ADD COLUMN IF NOT EXISTS sequencia_nfe_serie_confirmada text,
  ADD COLUMN IF NOT EXISTS sequencia_nfe_proximo_numero_confirmado integer;

ALTER TABLE public.nfe_documents
  ADD COLUMN IF NOT EXISTS ambiente_fiscal text;

COMMENT ON COLUMN public.organization_nfe_configs.ambiente_provedor IS 'Ambiente efetivo detectado nos retornos da Notaas: producao ou homologacao';
COMMENT ON COLUMN public.organization_nfe_configs.ambiente_provedor_verificado_em IS 'Data da última detecção do ambiente efetivo do provedor';
COMMENT ON COLUMN public.organization_nfe_configs.sequencia_nfe_desbloqueada_por IS 'Usuário que confirmou o alinhamento manual da sequência na Notaas';
COMMENT ON COLUMN public.organization_nfe_configs.sequencia_nfe_desbloqueada_em IS 'Data da confirmação de alinhamento da sequência';
COMMENT ON COLUMN public.organization_nfe_configs.sequencia_nfe_serie_confirmada IS 'Série fiscal confirmada no desbloqueio';
COMMENT ON COLUMN public.organization_nfe_configs.sequencia_nfe_proximo_numero_confirmado IS 'Próximo número declarado como configurado na Notaas';
COMMENT ON COLUMN public.nfe_documents.ambiente_fiscal IS 'Ambiente efetivo retornado pelo provedor para o documento';