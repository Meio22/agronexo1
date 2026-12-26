ALTER TYPE public.nfe_status ADD VALUE IF NOT EXISTS 'processando';

ALTER TABLE public.organization_nfe_configs
  ADD COLUMN IF NOT EXISTS crt text NOT NULL DEFAULT '1',
  ADD COLUMN IF NOT EXISTS serie_nfce text NOT NULL DEFAULT '1',
  ADD COLUMN IF NOT EXISTS nfce_csc_id text,
  ADD COLUMN IF NOT EXISTS nfce_csc_token text,
  ADD COLUMN IF NOT EXISTS cfop_padrao text NOT NULL DEFAULT '5102',
  ADD COLUMN IF NOT EXISTS cst_padrao text,
  ADD COLUMN IF NOT EXISTS csosn_padrao text DEFAULT '102',
  ADD COLUMN IF NOT EXISTS nfse_codigo_servico text,
  ADD COLUMN IF NOT EXISTS nfse_codigo_municipal text,
  ADD COLUMN IF NOT EXISTS nfse_aliquota_iss numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS nfse_iss_retido boolean NOT NULL DEFAULT false;

ALTER TABLE public.organization_nfe_configs ALTER COLUMN provider SET DEFAULT 'notaas';

ALTER TABLE public.nfe_documents
  ADD COLUMN IF NOT EXISTS tipo_documento_fiscal text NOT NULL DEFAULT 'nfe',
  ADD COLUMN IF NOT EXISTS modelo integer NOT NULL DEFAULT 55,
  ADD COLUMN IF NOT EXISTS provider_invoice_id text,
  ADD COLUMN IF NOT EXISTS pdf_url text,
  ADD COLUMN IF NOT EXISTS xml_url text,
  ADD COLUMN IF NOT EXISTS cstat text,
  ADD COLUMN IF NOT EXISTS xmotivo text,
  ADD COLUMN IF NOT EXISTS correcao_texto text,
  ADD COLUMN IF NOT EXISTS correcao_enviada_em timestamptz;

CREATE INDEX IF NOT EXISTS idx_nfe_documents_provider_invoice_id ON public.nfe_documents (provider_invoice_id);