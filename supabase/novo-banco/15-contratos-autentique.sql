-- Contratos enviados para assinatura eletrônica pela Autentique. Rodar depois do 14. Pode ser rodado de novo.
-- A tabela "contracts" já existe e guarda as vendas das cooperativas; estas são separadas dela.
BEGIN;

CREATE TABLE IF NOT EXISTS public.contratos_assinatura (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  titulo text NOT NULL CHECK (btrim(titulo) <> ''),
  descricao text,
  tipo text NOT NULL DEFAULT 'outro' CHECK (tipo IN ('prestacao_servicos','adesao','parceria','aditivo','termo','outro')),
  -- Caminhos no bucket "contratos-assinatura", sempre dentro da pasta do contrato
  caminho_original text,
  nome_arquivo text,
  caminho_assinado text,
  autentique_document_id text UNIQUE,
  is_sandbox boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','enviado','visualizado','parcial','assinado','recusado','cancelado','expirado')),
  parametros jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(parametros) = 'object'),
  -- O objeto "document" exatamente como foi para a Autentique
  documento_enviado jsonb,
  prazo_em timestamptz,
  -- Marcado antes da chamada: se a conexão cair, o próximo envio confere na Autentique antes de criar outro
  envio_iniciado_em timestamptz,
  ultimo_erro text,
  sincronizado_em timestamptz,
  sent_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status = 'rascunho' OR (autentique_document_id IS NOT NULL AND caminho_original IS NOT NULL AND sent_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_contratos_assinatura_org ON public.contratos_assinatura (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.contratos_assinatura_signatarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id uuid NOT NULL REFERENCES public.contratos_assinatura(id) ON DELETE CASCADE,
  ordem int NOT NULL,
  nome text NOT NULL DEFAULT '',
  email text,
  telefone text,
  cpf text,
  acao text NOT NULL DEFAULT 'SIGN' CHECK (acao IN ('SIGN','APPROVE','SIGN_AS_A_WITNESS','RECOGNIZE','ACKNOWLEDGE_RECEIPT','ENDORSE_IN_BLACK','ENDORSE_IN_WHITE')),
  entrega text NOT NULL DEFAULT 'email' CHECK (entrega IN ('email','link','whatsapp','sms')),
  verificacao text CHECK (verificacao IN ('SMS','MANUAL','UPLOAD','LIVE','PF_FACIAL')),
  posicoes jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(posicoes) = 'array'),
  autentique_public_id text UNIQUE,
  link_assinatura text,
  status text NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando','visualizado','em_analise','assinado','recusado')),
  falha_entrega text,
  visualizado_em timestamptz,
  assinado_em timestamptz,
  recusado_em timestamptz,
  motivo_recusa text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_contratos_signatarios ON public.contratos_assinatura_signatarios (contrato_id, ordem);

-- Histórico: ações do gestor e avisos da Autentique. O id do aviso impede processar o mesmo duas vezes.
CREATE TABLE IF NOT EXISTS public.contratos_assinatura_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id uuid NOT NULL REFERENCES public.contratos_assinatura(id) ON DELETE CASCADE,
  origem text NOT NULL CHECK (origem IN ('webhook','manual')),
  tipo text NOT NULL,
  autentique_evento_id text UNIQUE,
  usuario_email text,
  detalhe text,
  processado_em timestamptz,
  erro text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_contratos_eventos ON public.contratos_assinatura_eventos (contrato_id, created_at DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['contratos_assinatura','contratos_assinatura_signatarios','contratos_assinatura_eventos'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    -- Só as funções do servidor gravam
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('DROP POLICY IF EXISTS "Gestor do sistema consulta" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Gestor do sistema consulta" ON public.%I FOR SELECT TO authenticated USING (public.is_system_manager())', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['contratos_assinatura','contratos_assinatura_signatarios'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS atualiza_updated_at ON public.%I', t);
    EXECUTE format('CREATE TRIGGER atualiza_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column()', t);
  END LOOP;
END $$;
-- O administrador da cooperativa lê só os contratos dela que já foram enviados. Links de assinatura, CPF e histórico ficam só com o gestor.
DROP POLICY IF EXISTS "Cooperativa lê seus contratos enviados" ON public.contratos_assinatura;
CREATE POLICY "Cooperativa lê seus contratos enviados" ON public.contratos_assinatura FOR SELECT TO authenticated
  USING (status <> 'rascunho' AND public.has_org_role(organization_id, 'admin'));

-- ===== Arquivos =====
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('contratos-assinatura', 'contratos-assinatura', false, 20971520, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Quem enxerga o contrato (regras acima) enxerga os arquivos dele
DROP POLICY IF EXISTS "Contratos: ler arquivos" ON storage.objects;
CREATE POLICY "Contratos: ler arquivos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'contratos-assinatura' AND (public.is_system_manager()
    OR EXISTS (SELECT 1 FROM public.contratos_assinatura c WHERE c.id::text = split_part(name, '/', 1))));
-- O gestor envia o PDF antes de o contrato existir. Ninguém troca nem apaga pela tela.
DROP POLICY IF EXISTS "Contratos: gestor envia PDF" ON storage.objects;
CREATE POLICY "Contratos: gestor envia PDF" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'contratos-assinatura' AND public.is_system_manager()
    AND name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/original-[0-9]+\.pdf$');

NOTIFY pgrst, 'reload schema';
COMMIT;
