-- Notas fiscais de serviço (NFS-e) emitidas pelo Asaas para as cooperativas. Rodar depois do 12. Pode ser rodado de novo.

-- A NFS-e exige o endereço completo de quem recebe a nota
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS address_number text,
  ADD COLUMN IF NOT EXISTS address_complement text,
  ADD COLUMN IF NOT EXISTS neighborhood text;

CREATE TABLE IF NOT EXISTS public.configuracoes_fiscais_asaas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Garante uma linha só: as regras valem para o Agronexo inteiro
  unica boolean NOT NULL DEFAULT true UNIQUE CHECK (unica),
  municipal_service_id text,
  municipal_service_code text,
  municipal_service_name text NOT NULL CHECK (btrim(municipal_service_name) <> ''),
  -- O código do serviço em teste não é o mesmo de produção
  ambiente text CHECK (ambiente IN ('sandbox','producao')),
  retain_iss boolean NOT NULL DEFAULT false,
  iss numeric(6,3) NOT NULL DEFAULT 0 CHECK (iss BETWEEN 0 AND 100),
  cofins numeric(6,3) NOT NULL DEFAULT 0 CHECK (cofins BETWEEN 0 AND 100),
  csll numeric(6,3) NOT NULL DEFAULT 0 CHECK (csll BETWEEN 0 AND 100),
  inss numeric(6,3) NOT NULL DEFAULT 0 CHECK (inss BETWEEN 0 AND 100),
  ir numeric(6,3) NOT NULL DEFAULT 0 CHECK (ir BETWEEN 0 AND 100),
  pis numeric(6,3) NOT NULL DEFAULT 0 CHECK (pis BETWEEN 0 AND 100),
  -- Códigos da Reforma Tributária e situação de PIS/COFINS, com os nomes usados pelo Asaas
  impostos_extras jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(impostos_extras) = 'object'),
  descricao_servico_padrao text NOT NULL CHECK (btrim(descricao_servico_padrao) <> ''),
  observacoes_padrao text,
  emissao_automatica_ao_pagar boolean NOT NULL DEFAULT false,
  enviar_email_automatico boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (coalesce(municipal_service_id, municipal_service_code) IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.notas_fiscais (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperativa_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  cobranca_id uuid REFERENCES public.cobrancas_boletos(id) ON DELETE RESTRICT,
  -- Vazio enquanto o Asaas não confirma. Com status ERROR, a nota nem chegou lá: faltou algum dado.
  asaas_invoice_id text UNIQUE,
  asaas_payment_id text,
  ambiente text NOT NULL CHECK (ambiente IN ('sandbox','producao')),
  origem text NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual','automatica','asaas')),
  status text NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED','SYNCHRONIZED','AUTHORIZED','PROCESSING_CANCELLATION','CANCELED','CANCELLATION_DENIED','ERROR')),
  status_description text,
  numero_nf text,
  rps_serie text,
  rps_numero text,
  valor numeric(12,2) NOT NULL CHECK (valor > 0),
  deducoes numeric(12,2) NOT NULL DEFAULT 0 CHECK (deducoes >= 0),
  data_emissao date NOT NULL,
  descricao_servico text NOT NULL,
  observacoes text,
  municipal_service_id text,
  municipal_service_code text,
  municipal_service_name text,
  impostos jsonb NOT NULL DEFAULT '{}',
  pdf_url text,
  xml_url text,
  email_destino text,
  email_enviado_em timestamptz,
  email_erro text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Um boleto só tem uma nota valendo: impede nota em dobro quando dois avisos de pagamento chegam juntos
CREATE UNIQUE INDEX IF NOT EXISTS uq_nota_por_cobranca ON public.notas_fiscais (cobranca_id) WHERE status <> 'CANCELED';
CREATE INDEX IF NOT EXISTS idx_notas_cooperativa ON public.notas_fiscais (cooperativa_id, data_emissao DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['configuracoes_fiscais_asaas','notas_fiscais'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('DROP POLICY IF EXISTS "Gestor do sistema consulta" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Gestor do sistema consulta" ON public.%I FOR SELECT TO authenticated USING (public.is_system_manager())', t);
    EXECUTE format('DROP TRIGGER IF EXISTS atualiza_updated_at ON public.%I', t);
    EXECUTE format('CREATE TRIGGER atualiza_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column()', t);
  END LOOP;
END $$;
-- As notas só são gravadas pelas funções do servidor; as regras padrão, pela tela do gestor
GRANT INSERT, UPDATE ON public.configuracoes_fiscais_asaas TO authenticated;
DROP POLICY IF EXISTS "Gestor do sistema cria" ON public.configuracoes_fiscais_asaas;
CREATE POLICY "Gestor do sistema cria" ON public.configuracoes_fiscais_asaas FOR INSERT TO authenticated WITH CHECK (public.is_system_manager());
DROP POLICY IF EXISTS "Gestor do sistema altera" ON public.configuracoes_fiscais_asaas;
CREATE POLICY "Gestor do sistema altera" ON public.configuracoes_fiscais_asaas FOR UPDATE TO authenticated USING (public.is_system_manager()) WITH CHECK (public.is_system_manager());

NOTIFY pgrst, 'reload schema';
