ALTER TABLE public.organization_nfe_configs
  ADD COLUMN IF NOT EXISTS proximo_numero_nfe integer,
  ADD COLUMN IF NOT EXISTS proximo_numero_nfce integer;

-- corrige notas presas em "processando" de hoje que na verdade falharam
UPDATE public.nfe_documents
SET status = 'rejeitada',
    xmotivo = COALESCE(xmotivo, 'Emissão não concluída - numeração reiniciada')
WHERE status = 'processando'
  AND chave_acesso IS NULL
  AND created_at < now() - interval '5 minutes';